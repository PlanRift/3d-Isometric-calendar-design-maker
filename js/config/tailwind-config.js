window.tailwind = window.tailwind || {};
tailwind.config = {
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        display: ['Space Grotesk', 'sans-serif'],
      },
      colors: {
        studio: {
          bg: '#0c0c0e',
          panel: '#141417',
          card: '#1c1c21',
          hover: '#26262d',
          border: '#282830',
          accent: '#10b981',
          accentHover: '#059669',
        },
      },
    },
  },
};
