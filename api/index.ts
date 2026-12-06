import type { Request, Response } from "express";
import app from "../server/app";

export default function handler(req: Request, res: Response) {
  const url = new URL(req.url || "/", "http://localhost");
  const forwardedPath = url.searchParams.get("__path");
  if (forwardedPath !== null) {
    url.searchParams.delete("__path");
    const qs = url.searchParams.toString();
    const cleanPath = forwardedPath.replace(/^\/+/, "");
    req.url = `/api/${cleanPath}${qs ? `?${qs}` : ""}`;
  }
  return app(req, res);
}
