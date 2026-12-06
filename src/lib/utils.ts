import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const isLocalHost = (hostname: string) => hostname === "localhost" || hostname === "127.0.0.1";

export function checkServerUrl(url: string) {
  const { protocol, hostname } = new URL(url);
  const allowed =
    protocol === "https:" || (import.meta.env.DEV && protocol === "http:" && isLocalHost(hostname));
  if (!allowed) throw new Error("The server returned a file link that is not https");
  return url;
}
