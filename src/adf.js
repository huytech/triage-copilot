// Triage Copilot — inline markdown -> ADF for Jira comments.
// The draft first response uses **bold**, `code` and *italic*; Jira
// comments are ADF, so a plain-text wrap would show the markers literally
// (seen on the demo site: "**Medium**, `performance`").
// Pure functions, no Forge dependency, so they are unit-tested.

// Inverse of textToAdf's inline handling, for surfaces that show text
// literally (Rovo chat / its confirmation card): **bold**, `code` and
// *italic* markers would otherwise appear as raw characters.
export function stripInlineMarkdown(text) {
  return String(text ?? '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1');
}

export function textToAdf(text) {
  const inline = (line) => {
    const nodes = [];
    // Split keeping the delimiters: **bold**, `code`, *italic*.
    const parts = String(line).split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
    for (const part of parts) {
      if (!part) continue;
      let match;
      if ((match = /^\*\*([^*]+)\*\*$/.exec(part))) {
        nodes.push({ type: 'text', text: match[1], marks: [{ type: 'strong' }] });
      } else if ((match = /^`([^`]+)`$/.exec(part))) {
        nodes.push({ type: 'text', text: match[1], marks: [{ type: 'code' }] });
      } else if ((match = /^\*([^*]+)\*$/.exec(part))) {
        nodes.push({ type: 'text', text: match[1], marks: [{ type: 'em' }] });
      } else {
        nodes.push({ type: 'text', text: part });
      }
    }
    return nodes;
  };
  return {
    type: 'doc',
    version: 1,
    content: String(text)
      .split(/\n/)
      .map((line) => ({
        type: 'paragraph',
        content: line ? inline(line) : [],
      })),
  };
}
