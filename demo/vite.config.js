import { defineConfig } from 'vite'

let pages = { '/check': '/check.html', '/problem': '/problem.html' }

let answerForms = {
  name: 'answer-forms',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      if (request.method !== 'POST') return next()
      if (request.url === '/broken') return response.writeHead(500).end('The server broke')
      let page = pages[request.url]
      if (!page) return response.writeHead(303, { Location: '/thanks.html' }).end()
      // Shows the page at the address the form was sent to, as many sites do.
      Object.assign(request, { method: 'GET', url: page })
      next()
    })
  },
}

export default defineConfig({
  plugins: [answerForms],
  server: { strictPort: true, fs: { allow: ['..'] } },
})
