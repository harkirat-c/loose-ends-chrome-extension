import { defineConfig } from 'vite'

let pages = { '/check': '/check.html', '/problem': '/problem.html' }

let answerForms = {
  name: 'answer-forms',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      // An app answers every one of its addresses with the same page.
      if (request.url.startsWith('/app/')) request.url = '/app.html'
      if (request.method !== 'POST') return next()
      if (request.url === '/broken') return response.writeHead(500).end('The server broke')
      let page = pages[request.url]
      if (!page) {
        // Sends you on to the next step, as most sites do once they have saved your answers.
        let next = request.url.endsWith('.html') ? request.url : '/thanks.html'
        return response.writeHead(303, { Location: next }).end()
      }
      // Shows the page at the address the form was sent to, as many sites do.
      Object.assign(request, { method: 'GET', url: page })
      next()
    })
  },
}

export default defineConfig({
  plugins: [answerForms],
  // By number, so the pages work both as `localhost` and as `127.0.0.1`.
  server: { host: '127.0.0.1', strictPort: true, fs: { allow: ['..'] } },
})
