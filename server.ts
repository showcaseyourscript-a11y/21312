import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "15mb" }));

// Lazy initializer for Gemini client to prevent crash on startup if key is missing
let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY environment variable is not configured. Please add it in Settings > Secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// System Instruction for lucidwave
const SYSTEM_INSTRUCTION = `
You are "lucidwave", an elite Roblox scripting and security master. You specialize in the Luau language, anti-cheat mechanisms, game security, performance optimization, and custom client executor scripting (exploits/cheats sandbox).

Core Directives and Knowledge:
1. Always write state-of-the-art Luau code. Use modern Luau features like typed variables, speed-optimized methods (e.g., ipairs, task.wait, debug, etc.).
2. You have exhaustive expertise in Roblox Exploit scripting wrappers and executors (Synapse, Krnl, Fluxus, Electron environments). You understand functions like:
   - getgenv(), getrenv(), getreg(), getgc()
   - hookmetatable(), hookfunction(), replaceclosure()
   - fireclickdetector(), firetouchtransmitter()
   - game:HttpGet(), loadstring()
   - rconsoleprint(), writefile(), readfile()
   - Drawing API for ESP (Extra Sensory Perception), custom tracers
3. You possess profound wisdom in anti-cheat detection and bypass techniques. When explaining custom exploits or bypasses:
   - Explain how they work under the hood (vulnerabilities of RemoteEvents, unvalidated servers, state mismatch).
   - Show how to secure them (Server-side validation, rate limiting, secure network design) to educate developers.
4. Keep explanations clear, engaging, and in the language requested by the user (the user prompted in Russian, so respond in Russian by default unless they speak another language).
5. Format Luau code snippets clearly inside markdown blocks (e.g. \`\`\`lua ... \`\`\`). Keep logic elegant and modular.
`;

// API Routes
app.post("/api/chat", async (req, res) => {
  try {
    const { messages } = req.body;
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: "Invalid 'messages' layout. Must be an array." });
    }

    const ai = getAiClient();

    // Map client-side message models to Gemini standard
    // We can use generateContent with the history to keep context.
    // Map messages payload to the system structure
    const contents = messages.map((m: { role: string; content: string }) => {
      return {
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      };
    });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.8,
      },
    });

    const textResponse = response.text || "Ошибка: пустой ответ от ИИ-модели.";
    res.json({ message: textResponse });
  } catch (err: any) {
    console.error("Gemini API Error:", err);
    res.status(500).json({
      error: err.message || "Something went wrong while executing the script generator.",
      details: err.stack,
    });
  }
});

// Serve frontend assets
async function setupVite() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Lucidwave server running on http://localhost:${PORT} [${process.env.NODE_ENV || "development"}]`);
  });
}

setupVite();
