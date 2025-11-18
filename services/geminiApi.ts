import { GoogleGenAI, Type } from "@google/genai";
import { VideoData } from "../types";

/**
 * Uses the Gemini API to generate a deep, insightful analysis of a video's content and philosophy.
 * This function is explicitly forbidden from generating a transcript.
 * @param title The title of the video.
 * @param description The description of the video.
 * @param tags A comma-separated string of the video's tags.
 * @returns A promise that resolves to a string containing the content analysis.
 */
export const getDeepContentAnalysis = async (title: string, description: string, tags: string): Promise<string> => {
    try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

        const prompt = `
        As an expert YouTube content analyst, your ONLY task is to provide a deep, insightful analysis of a video's probable content, narrative, and underlying philosophy based on its metadata.
        
        **CRITICAL INSTRUCTIONS:**
        1.  **DO NOT** analyze the metadata itself (e.g., do not say "the title is effective..." or "the description is empty...").
        2.  **DO NOT** generate a transcript or attempt to guess the spoken words.
        3.  Act as if you have watched the video and are explaining its core message, story, and purpose.
        4.  Return ONLY a single, cohesive paragraph of your analysis.

        **Video Metadata to Analyze:**
        - Title: "${title}"
        - Description: "${description}"
        - Tags: ${tags || 'None'}`;

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
        });

        return response.text.trim();

    } catch (error) {
        console.error("Error calling Gemini API for analysis:", error);
        if (error instanceof Error) {
           return `Gemini API Error: ${error.message}`;
        }
        return "Analysis could not be generated.";
    }
};


/**
 * Ranks a list of videos by their overall performance using Gemini.
 * @param videos An array of video metadata objects.
 * @returns A promise that resolves to a sorted array of video IDs.
 */
export const rankVideosByPerformance = async (videos: VideoData[]): Promise<string[]> => {
     if (!videos || videos.length === 0) {
        return [];
    }

    try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        
        const videoListForPrompt = videos.map(v => ({
            id: v.video_id,
            title: v.title,
            views: v.view_count,
            likes: v.like_count,
            comments: v.comment_count,
            published: v.publish_date,
        }));

        const prompt = `As a YouTube data analyst, your task is to rank the following videos based on their overall performance. Performance is not just raw view count. A more powerful indicator is engagement (likes and comments) relative to views and the video's age (view velocity). A newer video with high engagement is likely performing better than a very old video with high views but low recent engagement.

        Analyze this list of videos considering view velocity and engagement rates:
        ${JSON.stringify(videoListForPrompt, null, 2)}

        Return a JSON object containing a single key "ranked_ids", which is an array of the video IDs, sorted from the best-performing video to the worst-performing.`;

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-pro',
            contents: prompt,
             config: {
                responseMimeType: 'application/json',
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        ranked_ids: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING }
                        }
                    }
                }
            }
        });

        const jsonText = response.text.trim();
        const parsedObject = JSON.parse(jsonText);
        
        return parsedObject.ranked_ids || [];

    } catch (error) {
        console.error("Error calling Gemini API for ranking:", error);
        // Fallback: return original order of IDs
        return videos.map(v => v.video_id);
    }
}