export type FitMode = 'custom' | 'width' | 'page' | 'actual';
export type Sidebar = 'thumbs' | 'outline' | 'comments' | null;

export type HighlightMark = {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CommentItem = { page: number; subtype: string; contents: string };
