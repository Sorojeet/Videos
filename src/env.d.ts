declare module '*.woff2' {
  const url: string;
  export default url;
}
declare namespace NodeJS {
  interface Require {
    context(dir: string, deep: boolean, match: RegExp): {
      keys(): string[];
      (key: string): unknown;
    };
  }
}
