// Renders real `.astro` files, React islands included, into a DOM.
import { getContainerRenderer } from '@astrojs/react/container-renderer';
import { loadRenderers } from 'astro:container';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';

type Component = Parameters<AstroContainer['renderToString']>[0];
type Options = NonNullable<Parameters<AstroContainer['renderToString']>[1]>;

export async function createPageRenderer() {
  const container = await AstroContainer.create({
    renderers: await loadRenderers([getContainerRenderer()]),
  });
  // Lets the container resolve the `client:*` directives of the islands.
  container.addClientRenderer({ name: '@astrojs/react', entrypoint: '@astrojs/react/client.js' });

  return async function render(component: Component, path: string, options: Options = {}) {
    const html = await container.renderToString(component, {
      partial: false,
      request: new Request(`https://example.test${path}`),
      ...options,
    });
    const window = new Window({ url: `https://example.test${path}` });
    window.document.write(html);

    return { html, window, document: window.document };
  };
}
