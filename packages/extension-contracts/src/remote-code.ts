/**
 * Code fetched from another address is not the code that was reviewed.
 * The file is not trusted: each piece is read once, so its size cannot make the check slow.
 */
export function loadsRemoteCode(html: string): boolean {
  const pieces = (start: RegExp, end: string) =>
    html
      .split(start)
      .slice(1)
      .map((piece) => piece.split(end, 1)[0]!.replace(/\s+/g, ''));
  return (
    pieces(/<script/i, '>').some((tag) => /src=["']?(?:https?:)?\/\//i.test(tag)) ||
    pieces(/import\s*\(/i, ')').some((source) => source.includes('//'))
  );
}
