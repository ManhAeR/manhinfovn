// Pictures a page may name: the ones in public/og/, and files uploaded in /admin (/tep/<name>-<hash>.<ext>, src/files.js)
export const OG_IMAGES = ['home', 'du-an', 'ghi-chu', 'lien-he', 'studio', 'pdf', 'vbhc', 'video', 'doc-van-ban', 'tao-ma-qr', 'tin-bao-mat', 'tin-ai', 'tin-windows-office', 'tin-phan-mem', 'tin-meo'].map((n) => `/og/og-${n}.jpg`);
export const UPLOAD = /^\/tep\/([a-z0-9-]{1,60}-[0-9a-f]{8}\.(jpg|png|webp|pdf|docx?|xlsx?|pptx?|zip))$/;
export const UPLOAD_IMAGE = /^\/tep\/[a-z0-9-]{1,60}-[0-9a-f]{8}\.(jpg|png|webp)$/;
