/** Stops the build with a message about a broken content file. */
export function failContent(message: string): never {
  throw new Error(`Invalid content: ${message}`);
}
