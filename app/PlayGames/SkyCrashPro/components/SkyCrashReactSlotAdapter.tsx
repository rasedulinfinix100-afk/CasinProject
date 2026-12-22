'use client';

import { createElement, Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';

export const SKYCRASH_LAYOUT_TEMPLATE = `
<main class="sky-app">
  <div data-udms-slot="header"></div>
  <div data-udms-slot="recent-rounds"></div>
  <div data-udms-slot="game-stage"></div>
  <div data-udms-slot="bet-deck"></div>
  <div data-udms-slot="footer"></div>
  <div data-udms-slot="drawer"></div>
  <div data-udms-slot="modal"></div>
  <div class="sky-bottom-safe"></div>
</main>`;

const REQUIRED = ['header','recent-rounds','game-stage','bet-deck','footer','drawer','modal'] as const;
const ALLOWED_TAGS = new Set(['main','div','section','header','footer','aside','nav','article','span','p','strong','b','small','label']);

type Props = { slots: Record<(typeof REQUIRED)[number], ReactNode>; template?: string };

function toReact(node: Node, slots: Props['slots'], key: string): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent;
  if (!(node instanceof HTMLElement)) return null;
  const slot = node.getAttribute('data-udms-slot');
  if (slot && REQUIRED.includes(slot as (typeof REQUIRED)[number])) return slots[slot as keyof typeof slots];
  const tag = node.tagName.toLowerCase();
  if (!ALLOWED_TAGS.has(tag)) return null;
  const props: Record<string, any> = { key };
  for (const attr of Array.from(node.attributes)) {
    const name = attr.name.toLowerCase();
    if (name === 'class') props.className = attr.value;
    else if (name === 'id' || name === 'title' || name === 'role' || name.startsWith('aria-') || name.startsWith('data-')) props[name] = attr.value;
  }
  return createElement(tag, props, ...Array.from(node.childNodes).map((child, index) => toReact(child, slots, key + '-' + index)));
}

export default function SkyCrashReactSlotAdapter({ slots, template = SKYCRASH_LAYOUT_TEMPLATE }: Props) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const rendered = useMemo(() => {
    if (!mounted || typeof DOMParser === 'undefined' || template.length > 100_000) return null;
    const doc = new DOMParser().parseFromString(template, 'text/html');
    const found = REQUIRED.map(name => doc.querySelectorAll('[data-udms-slot="' + name + '"]').length);
    if (found.some(count => count !== 1)) return null;
    return Array.from(doc.body.childNodes).map((node, index) => toReact(node, slots, 'layout-' + index));
  }, [mounted, slots, template]);
  if (rendered) return createElement(Fragment, null, ...rendered);
  return <main className="sky-app">
    {REQUIRED.map(name => <div key={name} data-udms-fallback-slot={name}>{slots[name]}</div>)}
    <div className="sky-bottom-safe" />
  </main>;
}
