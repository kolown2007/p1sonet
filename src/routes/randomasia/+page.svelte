<script lang="ts">
  import RandomAsia from '$lib/RandomAsia/random_asia.svelte';

  let { data } = $props();
</script>

<svelte:head>
  <title>Random_Asia</title>
</svelte:head>

<RandomAsia
  images={data.assets.images}
  glbs={data.assets.glbs}
  maxSprites={0}
  minSize={2}
  maxSize={8}
  maxGlbs={500}
  glbMinSize={0.8}
  glbMaxSize={2.5}
/>
