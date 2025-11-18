import { VideoData } from '../types';

/**
 * Parses an ISO 8601 duration string (e.g., "PT2M34S") and returns the total seconds.
 * @param duration The ISO 8601 duration string.
 * @returns The total duration in seconds.
 */
const parseDuration = (duration: string): number => {
    const matches = duration.match(/PT(\d+H)?(\d+M)?(\d+S)?/);
    if (!matches) return 0;

    matches.shift(); // remove full match
    let seconds = 0;
    const parts: { [key: string]: number } = { H: 3600, M: 60, S: 1 };

    for (const part of matches) {
        if (part) {
            const unit = part.charAt(part.length - 1);
            const amount = parseInt(part.slice(0, -1));
            seconds += parts[unit] * amount;
        }
    }
    return seconds;
};

/**
 * Extracts the YouTube video ID from various URL formats.
 * @param url The full YouTube URL.
 * @returns The 11-character video ID or null if not found.
 */
export const extractVideoId = (url: string): string | null => {
      if (!url) return null;
      try {
        const urlObj = new URL(url);
        // Handle short youtu.be links: https://youtu.be/VIDEO_ID
        if (urlObj.hostname === 'youtu.be') {
            return urlObj.pathname.slice(1).split('?')[0];
        }
        // Handle standard youtube.com links
        if (urlObj.hostname.includes('youtube.com')) {
            // Case 1: Standard video URL -> /watch?v=VIDEO_ID
            const videoIdFromV = urlObj.searchParams.get('v');
            if (videoIdFromV) return videoIdFromV;

            // Case 2: Shorts URL -> /shorts/VIDEO_ID
            const pathParts = urlObj.pathname.split('/');
            if (pathParts[1] === 'shorts' && pathParts[2]) {
                return pathParts[2].split('?')[0];
            }
        }
      } catch (e) {
        console.warn('URL constructor failed, falling back to regex.', e);
      }
      
      const regex = /(?:youtube\.com\/(?:[^\/\n\s]+\/\S+\/|(?:v|e(?:mbed)?|shorts)\/|\S*?[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
      const match = url.match(regex);
      return match ? match[1] : null;
}

/**
 * Extracts a channel ID or custom handle from a YouTube channel URL.
 * @param url The URL of the YouTube channel.
 * @returns An object with the type ('id' or 'handle') and the value.
 */
export const extractChannelIdentifier = (url: string): { type: 'id' | 'handle', value: string } | null => {
    try {
        const urlObj = new URL(url);
        const pathParts = urlObj.pathname.split('/').filter(p => p); // filter out empty strings

        if (pathParts[0] === 'channel' && pathParts[1]) {
            return { type: 'id', value: pathParts[1] };
        }
        if (pathParts[0] && pathParts[0].startsWith('@')) {
            return { type: 'handle', value: pathParts[0] };
        }
        // Legacy custom URLs are deprecated but we can try to treat them as handles
        if (pathParts[0] === 'c' && pathParts[1]) {
             return { type: 'handle', value: `@${pathParts[1]}` };
        }

    } catch (e) {
        console.error("Invalid URL provided for channel identifier extraction");
    }
    return null;
}

const getChannelId = async(channelUrl: string, apiKey: string): Promise<string> => {
    const identifier = extractChannelIdentifier(channelUrl);
    if (!identifier) {
        throw new Error("Could not identify channel ID or handle from URL.");
    }
    
    if (identifier.type === 'id') {
        return identifier.value;
    }
    
    // For handles, we must search to get the canonical channel ID
    const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(identifier.value)}&type=channel&key=${apiKey}`;
    const searchResponse = await fetch(searchUrl);
    const searchData = await searchResponse.json();
    if (!searchResponse.ok || !searchData.items || searchData.items.length === 0) {
        throw new Error(`Could not find channel with handle: ${identifier.value}`);
    }
    return searchData.items[0].id.channelId;
}


/**
 * Gets the uploads playlist ID for a given channel.
 * @param channelId The canonical ID of the YouTube channel.
 * @param apiKey The user's YouTube Data API v3 key.
 * @returns The uploads playlist ID.
 */
const getUploadsPlaylistId = async (channelId: string, apiKey: string): Promise<string> => {
    const url = `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`;
    const response = await fetch(url);
    const data = await response.json();

    if (!response.ok || !data.items || data.items.length === 0) {
        const message = data?.error?.message || `HTTP error! Status: ${response.status}`;
        throw new Error(`Channel not found. ${message}`);
    }

    const uploadsId = data.items[0]?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploadsId) {
        throw new Error("Could not find the uploads playlist for this channel.");
    }
    return uploadsId;
};

/**
 * Fetches video metadata for a list of video IDs and performs intelligent data cleaning.
 * @param videoIds Array of video IDs.
 * @param apiKey YouTube Data API key.
 * @returns A promise that resolves to an array of cleaned VideoData objects.
 */
const fetchVideoDetailsBatch = async (videoIds: string[], apiKey: string): Promise<VideoData[]> => {
    const videoDataList: VideoData[] = [];
    // API allows up to 50 IDs per request
    for (let i = 0; i < videoIds.length; i += 50) {
        const batchIds = videoIds.slice(i, i + 50);
        const url = `https://www.googleapis.com/youtube/v3/videos?id=${batchIds.join(',')}&key=${apiKey}&part=snippet,statistics,contentDetails`;
        
        try {
            const response = await fetch(url);
            if (!response.ok) {
                const errorData = await response.json();
                const message = errorData?.error?.message || `HTTP error! Status: ${response.status}`;
                console.error("Batch fetch failed:", message);
                continue; // Skip failed batch
            }
            const data = await response.json();
            if (!data.items) continue;

            for (const item of data.items) {
                const snippet = item.snippet;
                const statistics = item.statistics;
                const contentDetails = item.contentDetails;
                
                // --- INTELLIGENT & ROBUST DATA CLEANING ---

                // Step 1: Sanitize raw text to remove problematic invisible characters
                const INVISIBLE_CHARS_REGEX = /[\u200B-\u200D\uFEFF]/g;
                let rawTitle = (snippet.title || '').replace(INVISIBLE_CHARS_REGEX, '');
                let rawDescription = (snippet.description || '').replace(INVISIBLE_CHARS_REGEX, '');
                const apiTags = snippet.tags || [];

                // Step 2: Intelligently determine the real title
                // Sometimes the title is empty and placed in the first line of the description.
                if (!rawTitle.trim()) {
                    const lines = rawDescription.split('\n');
                    const firstLine = lines[0].trim();
                    // A simple heuristic: if the first line is short and doesn't look like a URL, treat it as the title.
                    if (firstLine && firstLine.length > 0 && firstLine.length < 150 && !firstLine.startsWith('http')) {
                        rawTitle = firstLine;
                        // Remove the first line from the description
                        rawDescription = lines.slice(1).join('\n');
                    }
                }
                
                // Step 3: Use a robust, Unicode-aware regex to find all hashtags
                const hashtagRegex = /#[\p{L}\p{N}_]+/gu;
                const titleHashtags = rawTitle.match(hashtagRegex) || [];
                const descriptionHashtags = rawDescription.match(hashtagRegex) || [];

                // Step 4: Consolidate all hashtags and ensure they are correctly formatted with '#'
                const tagSet = new Set<string>();
                // Add hashtags from API tags, ensuring they start with #
                apiTags.forEach(tag => {
                    const cleanedTag = tag.trim().replace(/\s/g, ''); // remove spaces
                    if (cleanedTag) {
                        tagSet.add(cleanedTag.startsWith('#') ? cleanedTag : `#${cleanedTag}`);
                    }
                });
                // Add hashtags found in title and description (they already have #)
                titleHashtags.forEach(tag => tagSet.add(tag.trim()));
                descriptionHashtags.forEach(tag => tagSet.add(tag.trim()));
                const finalTags = Array.from(tagSet).join(', ');

                // Step 5: Create clean versions of title and description by removing all hashtags
                let cleanedTitle = rawTitle.replace(hashtagRegex, '').replace(/\s+/g, ' ').trim();
                let cleanedDescription = rawDescription.replace(hashtagRegex, '').replace(/\s+/g, ' ').trim();

                videoDataList.push({
                    title: cleanedTitle,
                    video_id: item.id,
                    url: `https://www.youtube.com/watch?v=${item.id}`,
                    view_count: statistics.viewCount ? parseInt(statistics.viewCount, 10) : 0,
                    like_count: statistics.likeCount ? parseInt(statistics.likeCount, 10) : 0,
                    comment_count: statistics.commentCount ? parseInt(statistics.commentCount, 10) : 0,
                    publish_date: snippet.publishedAt ? snippet.publishedAt.split('T')[0] : 'N/A',
                    duration_seconds: contentDetails.duration ? parseDuration(contentDetails.duration) : 0,
                    description: cleanedDescription,
                    tags: finalTags,
                    // These will be filled by Gemini later
                    transcript: '', 
                    content: '',
                });
            }
        } catch (error) {
            console.error("Error in batch fetching from YouTube API:", error);
        }
    }
    return videoDataList;
};


const fetchLatestVideosDataPool = async (channelUrl: string, apiKey: string): Promise<VideoData[]> => {
    const channelId = await getChannelId(channelUrl, apiKey);
    const playlistId = await getUploadsPlaylistId(channelId, apiKey);
    const videoIds: string[] = [];
    let pageToken: string | undefined = undefined;
    const maxVideosToScan = 200; // Fetch a larger pool for better filtering

    while (videoIds.length < maxVideosToScan) {
        const remaining = maxVideosToScan - videoIds.length;
        const maxResults = Math.min(remaining, 50);
        
        let url = `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${playlistId}&maxResults=${maxResults}&key=${apiKey}`;
        if (pageToken) {
            url += `&pageToken=${pageToken}`;
        }

        const response = await fetch(url);
        const data = await response.json();

        if (!response.ok || !data.items) {
             const message = data?.error?.message || `HTTP error! Status: ${response.status}`;
            throw new Error(`Failed to fetch playlist items: ${message}`);
        }

        for (const item of data.items) {
            const videoId = item.contentDetails?.videoId;
            if (videoId) {
                videoIds.push(videoId);
            }
        }

        pageToken = data.nextPageToken;
        if (!pageToken) {
            break;
        }
    }
    
    if (videoIds.length === 0) {
        return [];
    }
    return await fetchVideoDetailsBatch(videoIds, apiKey);
};

export const fetchMostViewedVideosData = async (channelUrl: string, apiKey: string): Promise<VideoData[]> => {
    const channelId = await getChannelId(channelUrl, apiKey);
    const videoIds: string[] = [];
    let pageToken: string | undefined = undefined;
    const maxVideosToScan = 200;

    while (videoIds.length < maxVideosToScan) {
        const remaining = maxVideosToScan - videoIds.length;
        const maxResults = Math.min(remaining, 50);

        let url = `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${channelId}&maxResults=${maxResults}&order=viewCount&type=video&key=${apiKey}`;
        if (pageToken) {
            url += `&pageToken=${pageToken}`;
        }
        
        const response = await fetch(url);
        const data = await response.json();

         if (!response.ok || !data.items) {
             const message = data?.error?.message || `HTTP error! Status: ${response.status}`;
            throw new Error(`Failed to search most viewed videos: ${message}`);
        }

        for (const item of data.items) {
            if (item.id?.videoId) {
                videoIds.push(item.id.videoId);
            }
        }
        pageToken = data.nextPageToken;
        if (!pageToken) {
            break;
        }
    }
     if (videoIds.length === 0) {
        return [];
    }
    return await fetchVideoDetailsBatch(videoIds, apiKey);
};

// Main fetching function that decides which strategy to use
export const fetchChannelVideosData = async (channelUrl: string, apiKey: string, filterType: 'latest' | 'oldest' | 'bestPerforming'): Promise<VideoData[]> => {
    // This function acts as a pool fetcher for latest/oldest/bestPerforming.
    // The specific 'mostViewed' logic is handled by a different function.
    return fetchLatestVideosDataPool(channelUrl, apiKey);
}