const fs = require('node:fs/promises');
const path = require('node:path');

// Carregar pagina de erro 404
async function erro404(resposta) {

    const arquivo = path.join(__dirname, '../views/404.html');

    const conteudo = await fs.readFile(arquivo);

    resposta.writeHead(404, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
    });

    resposta.end(conteudo);
}

module.exports = erro404;
