# Project Animation Extensions

Drop optional project-specific custom animation `.tsx` modules into this folder at build time without modifying any generic template source files.

Each module should export `EXTENSION_ANIMATIONS`:

```tsx
import React from 'react';
import type { CustomAnimProps } from '../components/animations/CustomAnimations';

const MyCustomAnim: React.FC<CustomAnimProps> = ({ autoPlay }) => {
  // ...
  return <div />;
};

export const EXTENSION_ANIMATIONS: Record<string, React.FC<CustomAnimProps>> = {
  'my-custom-anim': MyCustomAnim,
};
```

`src/components/animations/index.tsx` automatically discovers all `src/extensions/*.tsx` files via `import.meta.glob`. If a `feature-map.json` references an unregistered custom animation name, the workbench automatically renders `GenericBehaviorFallback` with a clear illustrative label.
