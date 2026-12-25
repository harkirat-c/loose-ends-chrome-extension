import { defineConfig } from 'vite'

let answerForms = {
  name: 'answer-forms',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      if (request.method !== 'POST') return next()
      response.writeHead(303, { Location: '/thanks.html' }).end()
    })
  },
}

export default defineConfig({
  plugins: [answerForms],
  server: { strictPort: true, fs: { allow: ['..'] } },
})
