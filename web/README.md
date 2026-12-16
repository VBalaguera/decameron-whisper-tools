# Decameron web

The Decameron web page, built with React, TypeScript and Vite. It needs the `decameron-web` server; see the main README.

With the virtual environment active, this starts the server and the page together, on a free port for the server:

```bash
npm install
npm start
```

To start only the page:

```bash
npm run dev
```

The page then looks for the server on port 8000. If you started `decameron-web` on another port, set the same one here, for example `DECAMERON_PORT=8001 npm run dev`.
