require('dotenv').config();
const http = require('node:http');
const rotasPacientes = require('./src/routes/pacientes');
const rotasEmpresas = require('./src/routes/empresas');
const rotasUsuarios = require('./src/routes/usuarios');
const rotasConsultas = require('./src/routes/consultas');
const rotasAtendimentos = require('./src/routes/atendimentos');
const rotasAnamnese = require('./src/routes/anamnese');
const rotasExameFisico = require('./src/routes/exame-fisico');
const rotasDiagnostico = require('./src/routes/diagnostico');
const rotasPrescricao = require('./src/routes/prescricao');
const rotasExames = require('./src/routes/exames');
const rotasEvolucao = require('./src/routes/evolucao');
const rotasAnexos = require('./src/routes/anexos');
const { rotasLogin, sessoes } = require('./src/routes/login');
const servirArquivos = require('./src/utils/arquivos');
const erro404 = require('./src/utils/erro404');

// Verificar sessao
function verificarSessao(requisicao) {

    const cookies = requisicao.headers.cookie || '';

    const token = cookies.split(';').map(c => c.trim())
        .find(c => c.startsWith('sessao='));

    if (!token) return null;

    const codigo = token.split('=')[1];
    const sessao = sessoes.get(codigo);

    if (!sessao) return null;

    if (sessao.validade < Date.now()) {
        sessoes.delete(codigo);
        return null;
    }

    return sessao;
}

// Criar servidor
const servidor = http.createServer(async (requisicao, resposta) => {

    try {

        const rota = requisicao.url.split('?')[0];

        if (await rotasLogin(requisicao, resposta)) return;
        if (await rotasEmpresas(requisicao, resposta)) return;

        // Paginas publicas
        const paginasPublicas = [
            '/',
            '/home.html',
            '/login.html',
            '/cadastro-empresa.html'
        ];

        const arquivoPublico =
            rota.startsWith('/css/') ||
            rota.startsWith('/js/') ||
            rota.startsWith('/img/') ||
            rota.startsWith('/assets/');

        if (requisicao.method === 'GET' &&
            (paginasPublicas.includes(rota) || arquivoPublico)) {

            if (await servirArquivos(requisicao, resposta)) return;
        }

        // Verificar paginas inexistentes
        if (requisicao.method === 'GET' &&
            rota.endsWith('.html') &&
            !servirArquivos.paginaExiste(rota)) {

            await erro404(resposta);
            return;
        }

        // Proteger o sistema
        const sessao = verificarSessao(requisicao);

        if (!sessao) {

            if (rota.endsWith('.html')) {

                resposta.writeHead(302, {
                    'Location': '/login.html'
                });

                resposta.end();
                return;
            }

            resposta.writeHead(401, {
                'Content-Type': 'application/json; charset=utf-8'
            });

            resposta.end(JSON.stringify({
                mensagem: 'Acesso nao autorizado'
            }));

            return;
        }

        requisicao.usuario = sessao;

        resposta.setHeader('Cache-Control', 'no-store');

        // Rotas protegidas
        if (await rotasPacientes(requisicao, resposta)) return;
        if (await rotasUsuarios(requisicao, resposta)) return;
        if (await rotasConsultas(requisicao, resposta)) return;
        if (await rotasAtendimentos(requisicao, resposta)) return;
        if (await rotasAnamnese(requisicao, resposta)) return;
        if (await rotasExameFisico(requisicao, resposta)) return;
        if (await rotasDiagnostico(requisicao, resposta)) return;
        if (await rotasPrescricao(requisicao, resposta)) return;
        if (await rotasExames(requisicao, resposta)) return;
        if (await rotasEvolucao(requisicao, resposta)) return;
        if (await rotasAnexos(requisicao, resposta)) return;
        if (await servirArquivos(requisicao, resposta)) return;

        if (requisicao.method === 'GET' &&
            (rota.endsWith('.html') ||
            (requisicao.headers.accept || '').includes('text/html'))) {

            await erro404(resposta);
            return;
        }

        resposta.writeHead(404, {
            'Content-Type': 'application/json; charset=utf-8'
        });

        resposta.end(JSON.stringify({
            mensagem: 'Rota nao encontrada'
        }));

    } catch (erro) {

        console.error(erro);

        resposta.writeHead(500, {
            'Content-Type': 'application/json; charset=utf-8'
        });

        resposta.end(JSON.stringify({
            mensagem: 'Erro interno no servidor'
        }));
    }
});

// Iniciar servidor
const porta = Number(process.env.PORT) || 3000;

servidor.listen(porta, '0.0.0.0', () => {

    console.log('Servidor NEXO Saude rodando na porta ' + porta);

});
