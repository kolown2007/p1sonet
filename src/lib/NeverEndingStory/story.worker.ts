/// <reference lib="webworker" />

type WorkerRequest = { type: 'init' } | { type: 'generate'; story: string };
type WorkerResponse =
    | { type: 'status'; status: 'loading' }
    | { type: 'status'; status: 'ready'; device: 'webgpu' | 'wasm' }
    | { type: 'status'; status: 'fallback'; message: string }
    | { type: 'progress'; file: string; percent: number }
    | { type: 'prompt'; prompt: string }
    | { type: 'raw'; text?: string }
    | { type: 'sentence'; sentence: string; story: string }
    | { type: 'no-sentence' }
    | { type: 'error'; operation: 'load' | 'generate'; message: string };

const workerScope = self as DedicatedWorkerGlobalScope;
type ModelRuntime = Awaited<ReturnType<typeof loadGenerator>>;
let runtime: ModelRuntime | undefined;
let loading: Promise<void> | undefined;
let isGenerating = false;

const lastPercent = new Map<string, number>();

function reportProgress(info: { status: string; file?: string; progress?: number }): void {
    if (info.status !== 'progress' || !info.file || info.progress === undefined) return;

    const percent = Math.floor(info.progress / 10) * 10;
    if (lastPercent.get(info.file) === percent) return;

    lastPercent.set(info.file, percent);
    post({ type: 'progress', file: info.file, percent });
}

async function loadGenerator() {
    const { pipeline } = await import('@huggingface/transformers');

    if ('gpu' in navigator) {
        try {
            const generator = await pipeline(
                'text-generation',
                'onnx-community/SmolLM2-135M-ONNX',
                { device: 'webgpu', dtype: 'q4', progress_callback: reportProgress }
            );
            return { generator, device: 'webgpu' as const };
        } catch (error) {
            post({
                type: 'status',
                status: 'fallback',
                message: error instanceof Error ? error.message : String(error)
            });
        }
    } else {
        post({
            type: 'status',
            status: 'fallback',
            message: 'WebGPU is unavailable in this browser worker.'
        });
    }

    const generator = await pipeline(
        'text-generation',
        'onnx-community/SmolLM2-135M-ONNX',
        { device: 'wasm', dtype: 'q4', progress_callback: reportProgress }
    );
    return { generator, device: 'wasm' as const };
}

const normalize = (text: string) =>
    text.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();

function nextSentence(text: string, story: string): string {
    const candidates = text.trim().match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [];
    const existing = new Set(
        (story.match(/[^.!?]+[.!?]+/g) ?? []).map(normalize).filter(Boolean)
    );

    for (const candidate of candidates) {
        const sentence = candidate.trim();
        if (normalize(sentence).length > 8 && !existing.has(normalize(sentence))) {
            return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
        }
    }

    return '';
}

function storyContext(story: string): string {
    const sentences = story.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [story];
    if (sentences.length <= 4) return story;

    return [sentences[0], ...sentences.slice(-3)].join(' ').trim();
}

function post(message: WorkerResponse): void {
    workerScope.postMessage(message);
}

async function initialize(): Promise<void> {
    if (runtime) {
        post({ type: 'status', status: 'ready', device: runtime.device });
        return;
    }
    if (loading) return loading;

    loading = (async () => {
        post({ type: 'status', status: 'loading' });
        try {
            runtime = await loadGenerator();
            post({ type: 'status', status: 'ready', device: runtime.device });
        } catch (error) {
            post({
                type: 'error',
                operation: 'load',
                message: error instanceof Error ? error.message : String(error)
            });
        } finally {
            loading = undefined;
        }
    })();

    return loading;
}

async function generateNext(story: string): Promise<void> {
    if (!runtime || isGenerating) return;
    isGenerating = true;

    const context = storyContext(story);
    const prompt = `Write exactly one new sentence narrated by the japanese female ninja.Her story should be about adventure and how they overcome challenges to be with the one she loves. Continue her fictional story naturally and do not repeat or quote the story.\n\nStory:\n${context}\n\nNext sentence:`;

    try {
        post({ type: 'prompt', prompt });
        const result = await runtime.generator(prompt, {
            max_new_tokens: 24,
            return_full_text: false,
            do_sample: true,
            temperature: 0.7,
            top_p: 0.8,
            top_k: 20,
            repetition_penalty: 1.05
        });
        const output = result[0]?.generated_text;
        const text = typeof output === 'string' ? output.trim() : undefined;
        post({ type: 'raw', text });

        const sentence = text ? nextSentence(text, story) : '';
        if (sentence) {
            post({ type: 'sentence', sentence, story });
        } else {
            post({ type: 'no-sentence' });
        }
    } catch (error) {
        post({
            type: 'error',
            operation: 'generate',
            message: error instanceof Error ? error.message : String(error)
        });
    } finally {
        isGenerating = false;
    }
}

workerScope.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
    if (event.data.type === 'init') {
        void initialize();
    } else {
        void generateNext(event.data.story);
    }
});
