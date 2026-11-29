const banco = require('../config/database');
const crypto = require('node:crypto');

const sessoes = new Map();

function responder(resposta, status, mensagem) {
    resposta.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8'
    });

    resposta.end(JSON.stringify({ mensagem: mensagem }));
}

async function rotasLogin(requisicao, resposta) {

    // Usuario logado
    if (requisicao.method === 'GET' && requisicao.url === '/sessao') {

        const cookies = requisicao.headers.cookie || '';

        const token = cookies.split(';').map(c => c.trim())
            .find(c => c.startsWith('sessao='));

        const sessao = token ? sessoes.get(token.split('=')[1]) : null;

        if (!sessao || sessao.validade < Date.now()) {
            responder(resposta, 401, 'Sessão inválida.');
            return true;
        }

        try {

            const [usuarios] = await banco.execute(
                `SELECT usuarios.id, usuarios.nome, usuarios.perfil
                 FROM usuarios
                 INNER JOIN empresas ON empresas.id = usuarios.empresa_id
                 WHERE usuarios.id = ?
                 AND usuarios.empresa_id = ?
                 AND usuarios.status = 'Ativo'
                 AND empresas.status = 'Ativo'`,
                [sessao.id, sessao.empresa_id]
            );

            if (usuarios.length === 0) {
                responder(resposta, 401, 'Usuário não encontrado.');
                return true;
            }

            resposta.writeHead(200, {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'no-store'
            });

            resposta.end(JSON.stringify(usuarios[0]));

        } catch (erro) {

            console.error(erro);
            responder(resposta, 500, 'Erro ao buscar usuário.');

        }

        return true;
    }

    // Logout
    if (requisicao.method === 'POST' && requisicao.url === '/logout') {

        const cookies = requisicao.headers.cookie || '';

        const token = cookies.split(';').map(c => c.trim())
            .find(c => c.startsWith('sessao='));

        if (token) {
            sessoes.delete(token.split('=')[1]);
        }

        resposta.setHeader(
            'Set-Cookie',
            'sessao=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'
        );

        responder(resposta, 200, 'Sessão encerrada.');

        return true;
    }

    // Login
    if (requisicao.method !== 'POST' || requisicao.url !== '/login') {
        return false;
    }

    try {

        let corpo = '';

        for await (const parte of requisicao) {
            corpo += parte;

            if (corpo.length > 20000) {
                responder(resposta, 413, 'Dados muito grandes.');
                return true;
            }
        }

        const dados = JSON.parse(corpo);

        const email = String(dados.email || '').trim().toLowerCase();
        const senha = dados.senha;

        if (!email || typeof senha !== 'string' || !senha || senha.length > 128) {
            responder(resposta, 400, 'Informe o e-mail e a senha.');
            return true;
        }

        // Buscar usuario
        const [usuarios] = await banco.execute(
            `SELECT usuarios.* FROM usuarios
             INNER JOIN empresas ON empresas.id = usuarios.empresa_id
             WHERE usuarios.email = ?
             AND usuarios.status = 'Ativo'
             AND empresas.status = 'Ativo'`,
            [email]
        );

        if (usuarios.length === 0) {
            responder(resposta, 401, 'E-mail ou senha incorretos.');
            return true;
        }

        const usuario = usuarios[0];

        // Verificar senha
        const partes = usuario.senha.split(':');
        const salt = partes[0];
        const hash = partes[1];

        const senhaDigitada = crypto.scryptSync(senha, salt, 64);
        const senhaSalva = Buffer.from(hash, 'hex');

        if (senhaDigitada.length !== senhaSalva.length ||
            !crypto.timingSafeEqual(senhaDigitada, senhaSalva)) {

            responder(resposta, 401, 'E-mail ou senha incorretos.');
            return true;
        }

        // Criar sessao
        const token = crypto.randomBytes(32).toString('hex');

        sessoes.set(token, {
            id: usuario.id,
            empresa_id: usuario.empresa_id,
            perfil: usuario.perfil,
            validade: Date.now() + 3600000
        });

        resposta.setHeader(
            'Set-Cookie',
            'sessao=' + token + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=3600'
        );

        responder(resposta, 200, 'Login realizado com sucesso!');

    } catch (erro) {

        console.error(erro);
        responder(resposta, 500, 'Erro ao realizar login.');

    }

    return true;
}

module.exports = { rotasLogin, sessoes };