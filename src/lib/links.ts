const DOCUMENT = /scribd\.com\/(?:document|doc|presentation|embeds)\/(\d+)/i;
const PROFILE = /scribd\.com\/(?:user|u|author)\/\d+/i;

export const isProfile = (link: string) => PROFILE.test(link);
export const documentId = (link: string) => link.match(DOCUMENT)?.[1];

/** Every Scribd link in a blob of pasted text. */
export const findLinks = (text: string) =>
  text.split(/[\s<>"',;]+/).filter((part) => DOCUMENT.test(part) || PROFILE.test(part));
