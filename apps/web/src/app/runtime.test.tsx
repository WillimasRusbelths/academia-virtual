import { expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from './App';
test('la entrada pública ofrece acceso y registro en un único contenido principal', () => {
  const html=renderToStaticMarkup(<App />);
  expect(html.match(/<main\b/g)).toHaveLength(1);expect(html).toContain('href="/login"');expect(html).toContain('href="/registro"');expect(html).toContain('Academia');
});
