// The article text comes from the admin's editor as HTML, and every visitor's browser will show it.
// HTML can carry scripts (<script>, onclick="…", javascript: links), so before saving we keep ONLY
// the simple tags the editor makes, and remove everything else. sanitize-html does the cleaning.
import sanitizeHtml from 'sanitize-html';

// Pictures inside the text may only be our own uploaded ones: <img src="/api/articles/images/12">
export const IMAGE_SRC = /^\/api\/articles\/images\/(\d+)$/;

export function cleanArticleHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ['p', 'br', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 's', 'a', 'ul', 'ol', 'li', 'blockquote', 'img', 'hr'],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt'],
    },
    allowedSchemes: ['http', 'https', 'mailto'], // no javascript: or data: links
    allowProtocolRelative: false,
    transformTags: {
      // Links open in a new tab, and the other site can't control ours
      a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer nofollow' }),
      // The article title is the page's only big heading: other headings become h2 / h3
      h1: 'h2',
      h4: 'h3',
      h5: 'h3',
      h6: 'h3',
    },
    // A picture from anywhere else is removed
    exclusiveFilter: (frame) => frame.tag === 'img' && !IMAGE_SRC.test(frame.attribs.src ?? ''),
  });
}

// True if the cleaned text has no words and no picture (an empty article)
export function isEmptyHtml(html: string): boolean {
  const text = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).trim();
  return text === '' && !html.includes('<img');
}

// The ids of the pictures used inside the text
export function imageIdsIn(html: string): number[] {
  return [...html.matchAll(/src="\/api\/articles\/images\/(\d+)"/g)].map((m) => Number(m[1]));
}