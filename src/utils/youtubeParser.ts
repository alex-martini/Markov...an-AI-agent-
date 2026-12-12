export interface YouTubeParsedInfo {
  videoId: string;
  url: string;
  embedUrl: string;
}

export function parseYouTubeUrl(inputUrl: string): YouTubeParsedInfo | null {
  const trimmed = inputUrl.trim();
  if (!trimmed) return null;

  let videoId: string | null = null;

  // Handle youtu.be/VIDEO_ID
  const shortMatch = trimmed.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
  if (shortMatch) {
    videoId = shortMatch[1];
  }

  // Handle youtube.com/watch?v=VIDEO_ID or youtube.com/embed/VIDEO_ID
  if (!videoId) {
    const watchMatch = trimmed.match(
      /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/
    );
    if (watchMatch) {
      videoId = watchMatch[1];
    }
  }

  // If user pasted raw 11-char video ID
  if (!videoId && /^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    videoId = trimmed;
  }

  if (!videoId) return null;

  return {
    videoId,
    url: `https://www.youtube.com/watch?v=${videoId}`,
    embedUrl: `https://www.youtube.com/embed/${videoId}`,
  };
}

export function formatYouTubeContextContent(title: string, videoId: string, description?: string): string {
  return [
    `YouTube Video: ${title}`,
    `Video ID: ${videoId}`,
    `Watch URL: https://www.youtube.com/watch?v=${videoId}`,
    `Embed URL: https://www.youtube.com/embed/${videoId}`,
    description ? `\nDescription:\n${description}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
