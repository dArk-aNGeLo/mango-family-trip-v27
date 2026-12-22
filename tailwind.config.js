/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './season4/index.html',
    './season4/js/**/*.js'
  ],
  safelist: [
    'bg-ocean-50', 'bg-ocean-100', 'bg-ocean-600', 'bg-ocean-700', 'bg-ocean-800', 'bg-ocean-900',
    'text-ocean-700', 'text-ocean-800', 'text-ocean-900', 'border-ocean-200', 'border-ocean-300', 'border-ocean-600',
    'bg-sunset-50', 'bg-sunset-100', 'bg-sunset-500', 'bg-sunset-600', 'bg-sunset-700',
    'text-sunset-600', 'text-sunset-700', 'text-sunset-800', 'border-sunset-200', 'border-sunset-500',
    'bg-amber-50', 'bg-amber-100', 'bg-amber-400', 'bg-amber-500', 'bg-amber-600', 'bg-amber-700',
    'text-amber-700', 'text-amber-800', 'text-amber-900', 'text-amber-950', 'border-amber-200', 'border-amber-300',
    'bg-emerald-50', 'bg-emerald-100', 'bg-emerald-500', 'bg-emerald-600', 'bg-emerald-700',
    'text-emerald-700', 'text-emerald-800', 'text-emerald-900', 'border-emerald-200', 'border-emerald-300',
    'bg-rose-50', 'bg-rose-100', 'bg-rose-500', 'bg-rose-600', 'bg-rose-700',
    'text-rose-700', 'text-rose-800', 'border-rose-200', 'border-rose-300',
    'bg-indigo-50', 'bg-indigo-100', 'bg-indigo-500', 'bg-indigo-600', 'bg-indigo-700',
    'text-indigo-700', 'text-indigo-800', 'border-indigo-200',
    'bg-sky-50', 'bg-sky-100', 'bg-sky-600', 'bg-sky-700', 'bg-sky-800',
    'text-sky-700', 'text-sky-800', 'text-sky-900', 'border-sky-200', 'border-sky-300',
    'bg-purple-50', 'bg-purple-600', 'bg-purple-700', 'text-purple-800', 'border-purple-200',
    'bg-orange-50', 'bg-orange-100', 'bg-orange-600', 'bg-orange-700',
    'text-orange-700', 'text-orange-800', 'text-orange-900', 'border-orange-200', 'border-orange-300',
    'bg-teal-50', 'bg-teal-600', 'bg-teal-700', 'text-teal-700', 'text-teal-800', 'border-teal-200',
    'bg-slate-900', 'bg-slate-800', 'bg-slate-200', 'bg-slate-100', 'bg-slate-50',
    'ring-2', 'ring-offset-1', 'ring-slate-900', 'ring-ocean-200', 'ring-sky-200', 'ring-sunset-500',
    'selected', 'zoomed', 'ht-labels-hidden', 'ht-pins-hidden', 'active', 'hidden', 'flex', 'opacity-0', 'opacity-100'
  ],
  theme: {
    extend: {
      colors: {
        ocean: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          200: '#99f6e4',
          300: '#5eead4',
          400: '#2dd4bf',
          500: '#14b8a6',
          600: '#0d9488',
          700: '#0f766e',
          800: '#115e59',
          900: '#134e4a',
          950: '#042f2e'
        },
        sunset: {
          50: '#fff7ed',
          100: '#ffedd5',
          200: '#fed7aa',
          300: '#fdba74',
          400: '#fb923c',
          500: '#f97316',
          600: '#ea580c',
          700: '#c2410c',
          800: '#9a3412',
          900: '#7c2d12',
          950: '#431407'
        },
        sand: '#faf8f5'
      },
      fontFamily: {
        sans: ['"Pretendard"', '"Inter"', '-apple-system', 'BlinkMacSystemFont', '"Apple SD Gothic Neo"', '"Malgun Gothic"', 'sans-serif']
      }
    }
  },
  plugins: []
};
