import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  // נתיבים יחסיים: האתר עובד גם בתת-תיקייה של GitHub Pages
  base: './',
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        main: r('./index.html'),
        phone: r('./phone.html'),
        teacher: r('./teacher.html'),
        demoDesign: r('./demos/design.html'),
        demoBuilder: r('./demos/builder.html'),
        demoReaction: r('./demos/reaction.html'),
        demoLab: r('./demos/lab.html'),
        demoVideo: r('./demos/video.html'),
      },
    },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
  },
} as any);
