require('dotenv').config();

const banco = require('../src/config/database');
const crypto = require('node:crypto');

async function criarAdministrador() {
    let conexao;

    try {
        const senha = process.env.NEXO_ADMIN_PASSWORD;

        if (!senha || senha.length < 8) {
            console.log('Informe uma senha com pelo menos 8 caracteres.');
            return;
        }

        conexao = await banco.getConnection();
        await conexao.beginTransaction();

        // Verificar se o banco esta vazio
        const [empresas] = await conexao.query(
            'SELECT id FROM empresas LIMIT 1'
        );

        if (empresas.length > 0) {
            console.log('O banco ja possui uma empresa cadastrada.');
            await conexao.rollback();
            return;
        }

        // Cadastrar empresa
        const [empresa] = await conexao.query(
            'INSERT INTO empresas (nome, cnpj, telefone, email, status) VALUES (?, ?, ?, ?, ?)',
            [
                'Clínica NEXO Saúde',
                '11222333000181',
                '(11) 99999-0000',
                'contato@nexo.example',
                'Ativo'
            ]
        );

        // Proteger a senha
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = crypto.scryptSync(senha, salt, 64).toString('hex');
        const senhaProtegida = salt + ':' + hash;

        // Cadastrar administrador
        await conexao.query(
            'INSERT INTO usuarios (empresa_id, nome, cpf, email, senha, perfil, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [
                empresa.insertId,
                'Administrador NEXO',
                '12345678909',
                'admin@nexo.example',
                senhaProtegida,
                'Administrador',
                'Ativo'
            ]
        );

        await conexao.commit();

        console.log('Empresa e administrador cadastrados!');
        console.log('Email: admin@nexo.example');

    } catch (erro) {
        if (conexao) {
            await conexao.rollback();
        }

        console.log('Erro no cadastro inicial:', erro.code || 'Erro inesperado');

    } finally {
        if (conexao) {
            conexao.release();
        }

        await banco.end();
    }
}

criarAdministrador();
