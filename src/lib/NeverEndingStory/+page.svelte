<script lang="ts">
import { onMount } from 'svelte';

const initialStory = 'In 1930, I was a young medical ninja assigned in the Philippines,I met a local herbalist and began to fall in love with him.';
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

let story = $state(initialStory);
let visibleSentence = $state(initialStory);
let isGenerating = $state(false);
let worker: Worker | undefined;
let modelReady = $state(false);
let speechEnabled = $state(false);
let voices = $state<SpeechSynthesisVoice[]>([]);

const narrate = (text: string) => {
    if (!speechEnabled || !('speechSynthesis' in window) || !text.trim()) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'fil-PH';
    utterance.rate = 0.85;
    utterance.pitch = 0.9;

    const preferredVoice =
        voices.find((voice) =>
            /google.*(filipino|tagalog)|google.*fil/i.test(`${voice.name} ${voice.lang}`)
        ) ??
        voices.find((voice) =>
            /(fil-PH|tl-PH|fil|tagalog)/i.test(`${voice.name} ${voice.lang}`)
        ) ??
        voices.find((voice) =>
            /google.*english/i.test(`${voice.name} ${voice.lang}`)
        );
    if (preferredVoice) utterance.voice = preferredVoice;

    window.speechSynthesis.speak(utterance);
};

const toggleSpeech = () => {
    speechEnabled = !speechEnabled;
    if (!speechEnabled) {
        window.speechSynthesis?.cancel();
    } else {
        narrate(visibleSentence);
    }
};

onMount(() => {
    const loadVoices = () => {
        voices = window.speechSynthesis?.getVoices() ?? [];
    };
    loadVoices();
    window.speechSynthesis?.addEventListener('voiceschanged', loadVoices);

    const setStoryPrompt = (prompt: string) => {
        const seed = prompt.trim();
        if (!seed) {
            console.warn('[NeverEndingStory] Prompt cannot be empty.');
            return;
        }

        story = `${story} ${seed}`;
        console.info('[NeverEndingStory] Added story context:', seed);
    };

    window.setStoryPrompt = setStoryPrompt;
    return () => {
        window.speechSynthesis?.removeEventListener('voiceschanged', loadVoices);
        window.speechSynthesis?.cancel();
        if (window.setStoryPrompt === setStoryPrompt) {
            delete window.setStoryPrompt;
        }
    };
});

onMount(() => {
    console.info('[NeverEndingStory] Starting model worker...');
    const storyWorker = new Worker(new URL('./story.worker.ts', import.meta.url), {
        type: 'module'
    });
    worker = storyWorker;

    storyWorker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
        const message = event.data;
        switch (message.type) {
            case 'status':
                if (message.status === 'ready') {
                    modelReady = true;
                    console.info(`[NeverEndingStory] Story model ready on ${message.device}.`);
                } else if (message.status === 'loading') {
                    console.info('[NeverEndingStory] Loading story model in worker...');
                } else {
                    console.warn('[NeverEndingStory] WebGPU unavailable; falling back to WASM.', message.message);
                }
                break;
            case 'progress':
                console.info(`[NeverEndingStory] Downloading ${message.file}: ${message.percent}%`);
                break;
            case 'prompt':
                console.info('[NeverEndingStory] Model prompt:', message.prompt);
                break;
            case 'raw':
                console.info('[NeverEndingStory] Raw model response:', message.text);
                break;
            case 'sentence':
                if (story === message.story) {
                    story = `${story} ${message.sentence}`;
                    visibleSentence = message.sentence;
                    narrate(message.sentence);
                    console.info('[NeverEndingStory] Generated sentence:', message.sentence);
                } else {
                    console.warn('[NeverEndingStory] Discarded response for an outdated prompt.');
                }
                isGenerating = false;
                break;
            case 'no-sentence':
                console.warn('[NeverEndingStory] No new sentence returned.');
                isGenerating = false;
                break;
            case 'error':
                console.error(`[NeverEndingStory] ${message.operation} failed:`, message.message);
                modelReady = message.operation !== 'load';
                isGenerating = false;
                break;
        }
    });

    storyWorker.addEventListener('error', (event) => {
        console.error('[NeverEndingStory] Worker failed.', event.message);
        modelReady = false;
        isGenerating = false;
    });

    storyWorker.postMessage({ type: 'init' });

    return () => {
        storyWorker.terminate();
        if (worker === storyWorker) worker = undefined;
    };
});

async function generateNextPart() {
    if (!worker || !modelReady || isGenerating) return;
    isGenerating = true;
    console.info('[NeverEndingStory] Generating next sentence...');
    worker.postMessage({ type: 'generate', story });
}

$effect(() => {
    if (!modelReady) return;
    const interval = setInterval(generateNextPart, 12000);
    return () => clearInterval(interval);
});
</script>

<main>
    <p>{visibleSentence}</p>

    <button class="speech-button" onclick={toggleSpeech} aria-pressed={speechEnabled}>
        {speechEnabled ? 'Shhh' : 'Narrate'}
    </button>
</main>

<style>
    main {
        position: fixed;
        inset: 0;
        display: grid;
        place-items: center;

        width: 100vw;
        height: 100vh;
        height: 100dvh;
        box-sizing: border-box;
        padding: clamp(1rem, 5vw, 4rem);

        overflow: hidden;
        background: url('/bg.png') center / cover no-repeat;
    }

    p {
        margin: 0;
        width: min(60ch, 70vw);
        color: #8b2222;
        font-size: clamp(1rem, 4vmin, 3rem);
        line-height: 1.4;
        text-align: center;
        white-space: normal;
        overflow-wrap: break-word;
        font-family:'comic sans ms', 'comic sans';
    }

    .speech-button {
        position: absolute;
        left: 50%;
        bottom: 1.25rem;
        transform: translateX(-50%);
        border: 1px solid #414141;
        border-radius: 999px;
        padding: 0.7rem 1rem;
        background: rgba(18, 2, 2, 0);
        color: #741414;
        cursor: pointer;
     
    }

    @media (orientation: portrait) {
        p {
            width: 90%;
        }
    }
</style>