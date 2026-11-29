const banco = require('../config/database');
const crypto = require('node:crypto');

// Enviar resposta
function responder(resposta, status, mensagem) {
    resposta.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8'
    });

    resposta.end(JSON.stringify({ mensagem: mensagem }));
}

// Rota de cadastro
async function rotasEmpresas(requisicao, resposta) {

    if (requisicao.method !== 'POST' || requisicao.url !== '/empresas') {
        return false;
    }

    let conexao;

    try {

        // Receber os dados
        let corpo = '';

        for await (const parte of requisicao) {
            corpo += parte;

            if (corpo.length > 20000) {
                responder(resposta, 413, 'Dados muito grandes.');
                return true;
            }
        }

        const dados = JSON.parse(corpo);

        // Dados da empresa
        const empresa = dados.empresa.trim();
        const cnpj = dados.cnpj.replace(/\D/g, '');
        const telefone = dados.telefone.trim();
        const emailEmpresa = dados.email_empresa.trim().toLowerCase();

        // Dados do administrador
        const nome = dados.nome.trim();
        const cpf = dados.cpf.replace(/\D/g, '');
        const email = dados.email.trim().toLowerCase();
        const senha = dados.senha;
        const confirmarSenha = dados.confirmar_senha;

        // Validar campos
        if (!empresa || !cnpj || !telefone || !emailEmpresa ||
            !nome || !cpf || !email || !senha) {

            responder(resposta, 400, 'Preencha todos os campos.');
            return true;
        }

        if (cpf.length !== 11) {
            responder(resposta, 400, 'CPF inválido.');
            return true;
        }

        if (cnpj.length !== 14) {
            responder(resposta, 400, 'CNPJ inválido.');
            return true;
        }

        const formatoEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!formatoEmail.test(email) || !formatoEmail.test(emailEmpresa)) {
            responder(resposta, 400, 'E-mail inválido.');
            return true;
        }

        if (typeof senha !== 'string' || senha.length < 8 || senha.length > 128) {
            responder(resposta, 400, 'A senha deve ter entre 8 e 128 caracteres.');
            return true;
        }

        if (senha !== confirmarSenha) {
            responder(resposta, 400, 'As senhas não são iguais.');
            return true;
        }

        if (dados.termos !== true) {
            responder(resposta, 400, 'Aceite os termos de uso.');
            return true;
        }

        // Proteger a senha
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = crypto.scryptSync(senha, salt, 64).toString('hex');
        const senhaProtegida = salt + ':' + hash;

        // Conectar ao banco
        conexao = await banco.getConnection();

        await conexao.beginTransaction();

        // Cadastrar empresa
        const [resultado] = await conexao.execute(
            `INSERT INTO empresas (nome, cnpj, telefone, email)
             VALUES (?, ?, ?, ?)`,
            [empresa, cnpj, telefone, emailEmpresa]
        );

        const empresaId = resultado.insertId;

        // Cadastrar administrador
        await conexao.execute(
            `INSERT INTO usuarios
             (empresa_id, nome, cpf, email, senha, perfil)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [empresaId, nome, cpf, email, senhaProtegida, 'Administrador']
        );

        await conexao.commit();

        responder(resposta, 201, 'Empresa cadastrada com sucesso!');

    } catch (erro) {

        if (conexao) {
            await conexao.rollback();
        }

        if (erro.code === 'ER_DUP_ENTRY') {
            responder(resposta, 409, 'CNPJ ou e-mail já cadastrado.');

        } else if (erro instanceof SyntaxError || erro instanceof TypeError) {
            responder(resposta, 400, 'Dados inválidos.');

        } else {
            console.error(erro);
            responder(resposta, 500, 'Erro ao realizar cadastro.');
        }

    } finally {

        if (conexao) {
            conexao.release();
        }

    }

    return true;
}

module.exports = rotasEmpresas;