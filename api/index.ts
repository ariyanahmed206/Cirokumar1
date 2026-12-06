import type { Request, Response } from "express";
import app from "../server/app.js";

export default function handler(req: Request, res: Response): Promise<void> {
  return new Promise((resolve) => {
    try {
      const url = new URL(req.url || "/", "http://localhost");
      const forwardedPath = url.searchParams.get("__path");
      if (forwardedPath !== null) {
        url.searchParams.delete("__path");
        const qs = url.searchParams.toString();
        const cleanPath = forwardedPath.replace(/^\/+/, "");
        req.url = `/api/${cleanPath}${qs ? `?${qs}` : ""}`;
      }

      // If Vercel already parsed JSON body into an object, tell Express body-parser not to re-read the consumed stream
      const reqWithFlag = req as Request & { _body?: boolean };
      if (
        req.body !== undefined &&
        req.body !== null &&
        typeof req.body === "object" &&
        !Buffer.isBuffer(req.body)
      ) {
        reqWithFlag._body = true;
      } else if (typeof req.body === "string" && req.body.trim().startsWith("{")) {
        try {
          req.body = JSON.parse(req.body);
          reqWithFlag._body = true;
        } catch {
          // Let express.json handle it
        }
      }

      res.once("finish", () => resolve());
      res.once("close", () => resolve());

      app(req, res);
    } catch (err) {
      console.error("[vercel handler error]", err);
      if (!res.headersSent) {
        res.status(500).json({
          error: "সার্ভার ফাংশন চালু করতে সমস্যা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।",
        });
      }
      resolve();
    }
  });
}
