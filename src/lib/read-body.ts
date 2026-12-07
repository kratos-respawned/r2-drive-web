export class TooLargeError extends Error {
  constructor(maxBytes: number) {
    super(`The file is over the ${Math.round(maxBytes / 1024 / 1024)} MiB limit`);
  }
}

export const readBody = async (response: Response, type: string, maxBytes = Infinity) => {
  if (maxBytes === Infinity) return new Blob([await response.blob()], { type });
  const reader = response.body?.getReader();
  const parts: BlobPart[] = [];
  let size = 0;
  for (let read = await reader?.read(); read && !read.done; read = await reader?.read()) {
    size += read.value.byteLength;
    if (size > maxBytes) {
      await reader?.cancel();
      throw new TooLargeError(maxBytes);
    }
    parts.push(read.value);
  }
  return new Blob(parts, { type });
};
