import 'react';

// Lets style={{ '--p': '50%' }} pass the type check: the stylesheet reads a few such values.
declare module 'react' {
  interface CSSProperties {
    [name: `--${string}`]: string | number | undefined;
  }
}
