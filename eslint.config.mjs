import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Recomendaciones de rendimiento de React 19: avisan, pero no bloquean (los casos actuales son
      // sincronizaciones intencionadas con el servidor, la URL o el DOM).
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts", "scripts/**/*.js"] },
];

export default config;
