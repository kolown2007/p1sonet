export async function load({ fetch }) {
  const apiUrls = [
    'https://kolown.net/api/brunswick',
    'https://kolown.net/api/ph_collagian',
    'https://kolown.net/api/random_asia'
  ];

  const responses = await Promise.all(
    apiUrls.map(async (apiUrl) => {
      try {
        const response = await fetch(apiUrl);
        if (!response.ok) return null;

        return (await response.json()) as { images?: unknown };
      } catch {
        return null;
      }
    })
  );

  const images = [
    ...new Set(
      responses.flatMap((payload) =>
        payload && Array.isArray(payload.images)
          ? payload.images.filter((url): url is string => typeof url === 'string')
          : []
      )
    )
  ];

  return {
    assets: {
      images,
      glbs: [
        'https://kolown.net/storage/library/chronoescape/glb/jollibee.glb',
        'https://kolown.net/storage/library/chronoescape/glb/mario.glb',
         'https://kolown.net/storage/library/chronoescape/glb/rabbit.glb',
      ]
    }
  };
}
