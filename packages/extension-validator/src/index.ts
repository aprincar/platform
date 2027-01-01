import { validateExtensionManifest, type ExtensionManifest } from '@aprincar/extension-contracts';
import { hasSkill } from '@aprincar/skill-graph';
// The file is not trusted. Each piece is read once, so its size cannot make the check slow.
export function hasRemoteOrDynamicCode(html: string) {
  const pieces = (start: RegExp, end: string) =>
    html
      .split(start)
      .slice(1)
      .map((piece) => piece.split(end, 1)[0]!.replace(/\s+/g, ''));
  return (
    pieces(/<script/i, '>').some((tag) => /src=["']?(?:https?:)?\/\//i.test(tag)) ||
    pieces(/import\s*\(/i, ')').some((source) => source.includes('//')) ||
    /eval\s*\(/.test(html)
  );
}

export function validateGamePackage(manifest: unknown, html: string) {
  const base = validateExtensionManifest(manifest);
  const errors = [...base.errors];
  if (base.ok && base.manifest) {
    for (const skill of [
      ...base.manifest.contributes.skills,
      ...(base.manifest.contributes.secondarySkills ?? []),
    ])
      if (!hasSkill(skill)) errors.push(`unknown skill: ${skill}`);
    if (hasRemoteOrDynamicCode(html)) errors.push('remote or dynamic executable code is forbidden');
  }
  return { ok: errors.length === 0, errors, manifest: base.manifest as ExtensionManifest | undefined };
}
