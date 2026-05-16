const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * Generates 6–10 sequential tasks for a wish using Claude Sonnet.
 * Called once per wish — result is cached in DB, never called again for same wish.
 *
 * @param {string} transcript - Wish transcript from Gemini
 * @param {string} emotionalTone - Detected tone e.g. "excited", "nervous", "determined"
 * @returns {Array} Array of task objects
 */
async function generateTasks(transcript, emotionalTone) {
  const message = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 1024,
    messages: [
      {
        role: 'user',
        content: `You are a goal coach for young adults in India (18–30 years old).
A user has recorded a video stating their wish.

Wish transcript: "${transcript}"
Detected emotional tone: ${emotionalTone}

Generate exactly 6–10 sequential, actionable tasks to help them achieve this wish.
Tasks should be specific, realistic, and progressively build on each other.
Harder or more significant tasks should award more points.

Return ONLY a valid JSON array with no preamble, no markdown, no explanation:
[
  {
    "title": "short task title",
    "description": "1–2 sentence description of exactly what to do",
    "proof_type": "voice_note",
    "points": <integer between 40 and 500>,
    "order_index": <1-based integer>
  }
]`
      }
    ]
  });

  const raw = message.content[0].text.trim();
  // Strip any accidental markdown fences
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
  return JSON.parse(cleaned);
}

module.exports = { generateTasks };
