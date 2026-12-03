"use client";

import { useEffect } from "react";

/**
 * Разноцветные буквы — только в главных заголовках страниц (h1 в <main>)
 * и в названии сайта (data-candy). Стили ::highlight(candy-N) в globals.css.
 *
 * Работает через CSS Custom Highlight API — браузер красит диапазоны текста,
 * а DOM не меняется: никаких обёрток-span, никакого innerHTML. Поэтому React,
 * ссылки, кнопки и формы работают как раньше, а текст выделяется и копируется.
 *
 * Не красятся: пробелы и переносы (не сдвигают очерёдность цветов), эмодзи,
 * SVG, поля ввода и всё декоративное с aria-hidden="true".
 */

const COLOR_COUNT = 9;
const CANDY_SELECTOR = "main h1:not([data-no-candy]), [data-candy]";
const SKIP_SELECTOR =
  "svg, script, style, noscript, textarea, input, select, option, code, pre, [aria-hidden='true'], [data-no-candy]";
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3|\uFE0F/u;
const SPACE = /^\s+$/u;

type Painted = [Range, number][];

export default function CandyLetters() {
  useEffect(() => {
    if (typeof CSS === "undefined" || !("highlights" in CSS) || typeof Highlight === "undefined") return;

    const highlights = Array.from({ length: COLOR_COUNT }, () => new Highlight());
    highlights.forEach((h, i) => CSS.highlights.set(`candy-${i}`, h));

    const painted = new Map<Text, Painted>();
    const segmenter = new Intl.Segmenter("ru", { granularity: "grapheme" });

    function clear(node: Text) {
      const list = painted.get(node);
      if (!list) return;
      for (const [range, color] of list) highlights[color].delete(range);
      painted.delete(node);
    }

    function paint(node: Text) {
      clear(node);
      const parent = node.parentElement;
      if (!parent || !node.isConnected || !parent.closest(CANDY_SELECTOR) || parent.closest(SKIP_SELECTOR)) return;
      const text = node.data;
      if (!text.trim()) return;

      const list: Painted = [];
      let n = 0;
      // По графемам: «й», «ё», составные символы и пары суррогатов — одна буква.
      for (const { segment, index } of segmenter.segment(text)) {
        if (SPACE.test(segment) || EMOJI.test(segment)) continue;
        const range = new Range();
        range.setStart(node, index);
        range.setEnd(node, index + segment.length);
        const color = n % COLOR_COUNT;
        highlights[color].add(range);
        list.push([range, color]);
        n += 1;
      }
      painted.set(node, list);
    }

    function eachText(root: Node, fn: (t: Text) => void) {
      if (root.nodeType === Node.TEXT_NODE) {
        fn(root as Text);
        return;
      }
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let t = walker.nextNode(); t; t = walker.nextNode()) fn(t as Text);
    }

    eachText(document.body, paint);

    // Новый и изменённый текст (переходы между страницами, чат, таймер)
    // докрашиваем пачкой раз в кадр.
    const pending = new Set<Node>();
    let frame = 0;
    const flush = () => {
      frame = 0;
      for (const root of pending) if (root.isConnected) eachText(root, paint);
      pending.clear();
      for (const node of painted.keys()) if (!node.isConnected) clear(node);
    };
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData") pending.add(record.target);
        else {
          record.addedNodes.forEach((n) => pending.add(n));
          // Изменился класс/атрибут (например, aria-hidden) — перекрасить элемент.
          if (record.type === "attributes") pending.add(record.target);
        }
      }
      if (!frame) frame = requestAnimationFrame(flush);
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["aria-hidden", "data-no-candy"],
    });

    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      for (let i = 0; i < COLOR_COUNT; i += 1) CSS.highlights.delete(`candy-${i}`);
    };
  }, []);

  return null;
}
