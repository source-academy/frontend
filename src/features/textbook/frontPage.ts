/** The title page of a textbook, as the textbook publishes it (`front.json`). */
export type FrontPage = {
  title: string;
  subtitle?: string;
  authors?: { name: string; with?: string; role: string }[];
  licenses?: {
    badge?: { src: string; alt: string; href: string };
    text: (string | { text: string; href: string })[];
  }[];
};
