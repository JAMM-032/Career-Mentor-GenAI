# Career Mentor

Career Mentor is a static browser app that can be deployed to GitHub Pages. It needs no build step, backend, or deployment environment variables.

## Run locally

Install Node.js 20 or newer, then run:

```sh
npm start
```

Open [Career Mentor locally](http://127.0.0.1:4173). On first use, enter an API URL, API key, and model name in Settings. All three are required before the mentor can continue. The settings are stored in that browser's `localStorage`; the key is sent directly from the browser to the API URL you provide.

The endpoint must support OpenAI-compatible Chat Completions with JSON object responses and allow browser requests from the site (CORS). The API URL should be the full endpoint, for example `https://api.example.com/v1/chat/completions`. Use your own key and review the provider's data handling terms before sharing personal information.

## Deploy to GitHub Pages

The Actions workflow in `.github/workflows/pages.yml` publishes the `public` directory. Enable GitHub Pages for the repository with **GitHub Actions** as the deployment source. The workflow needs no API secrets or environment variables; each visitor configures their own endpoint, key, and model in Settings.

The browser sends requests and student information directly to the configured API. Do not configure or publish a shared API key for a public site.
