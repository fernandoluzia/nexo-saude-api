const banco = require('../config/database');
const crypto = require('node:crypto');
const { sessoes } = require('./login');

function responder(resposta, status, dados) {

    resposta.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8'
    });

    resposta.end(JSON.stringify(dados));
}

async function rotasUsuarios(requisicao, resposta) {

    const rota = requisicao.url.split('?')[0];
    const partes = rota.split('/');

    if (rota !== '/usuarios' && !/^\/usuarios\/[1-9]\d*$/.test(rota)) {
        return false;
    }

    const id = Number(partes[2]);
    const empresaId = requisicao.usuario.empresa_id;

    // Verificar permissao
    if (requisicao.usuario.perfil !== 'Administrador') {

        responder(resposta, 403, {
            mensagem: 'Acesso não permitido.'
        });

        return true;
    }

    try {

        // GET - Consultar usuarios
        if (requisicao.method === 'GET') {

            if (id) {

                const [usuarios] = await banco.execute(
                    `SELECT id, nome, cpf, email, perfil, status
                     FROM usuarios
                     WHERE id = ? AND empresa_id = ?`,
                    [id, empresaId]
                );

                if (usuarios.length === 0) {

                    responder(resposta, 404, {
                        mensagem: 'Usuário não encontrado.'
                    });

                    return true;
                }

                responder(resposta, 200, usuarios[0]);

            } else {

                const [usuarios] = await banco.execute(
                    `SELECT id, nome, cpf, email, perfil, status
                     FROM usuarios
                     WHERE empresa_id = ?
                     ORDER BY nome`,
                    [empresaId]
                );

                responder(resposta, 200, usuarios);
            }

            return true;
        }

        // Receber dados do POST e PUT
        if (
            (requisicao.method === 'POST' && rota === '/usuarios') ||
            (requisicao.method === 'PUT' && id)
        ) {

            let corpo = '';

            for await (const parte of requisicao) {

                corpo += parte;

                if (corpo.length > 20000) {

                    responder(resposta, 413, {
                        mensagem: 'Dados muito grandes.'
                    });

                    return true;
                }
            }

            const dados = JSON.parse(corpo);

            const nome = String(dados.nome || '').trim();
            const cpf = String(dados.cpf || '').replace(/\D/g, '');
            const email = String(dados.email || '').trim().toLowerCase();
            const senha = dados.senha;
            const perfil = dados.perfil;
            const status = dados.status || 'Ativo';

            // Validar dados
            if (!nome || !cpf || !email || !perfil ||
                nome.length > 150 || email.length > 150) {

                responder(resposta, 400, {
                    mensagem: 'Confira os campos informados.'
                });

                return true;
            }

            if (cpf.length !== 11) {

                responder(resposta, 400, {
                    mensagem: 'CPF inválido.'
                });

                return true;
            }

            const formatoEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

            if (!formatoEmail.test(email)) {

                responder(resposta, 400, {
                    mensagem: 'E-mail inválido.'
                });

                return true;
            }

            const perfis = [
                'Administrador',
                'Médico',
                'Recepcionista'
            ];

            if (!perfis.includes(perfil)) {

                responder(resposta, 400, {
                    mensagem: 'Perfil inválido.'
                });

                return true;
            }

            if (!['Ativo', 'Inativo'].includes(status)) {

                responder(resposta, 400, {
                    mensagem: 'Status inválido.'
                });

                return true;
            }

            // POST - Cadastrar usuario
            if (requisicao.method === 'POST') {

                if (typeof senha !== 'string' ||
                    senha.length < 8 || senha.length > 128) {

                    responder(resposta, 400, {
                        mensagem: 'A senha deve ter entre 8 e 128 caracteres.'
                    });

                    return true;
                }

                const salt = crypto.randomBytes(16).toString('hex');

                const hash = crypto.scryptSync(senha, salt, 64)
                    .toString('hex');

                const senhaProtegida = salt + ':' + hash;

                await banco.execute(
                    `INSERT INTO usuarios
                     (empresa_id, nome, cpf, email, senha, perfil)
                     VALUES (?, ?, ?, ?, ?, ?)`,
                    [empresaId, nome, cpf, email, senhaProtegida, perfil]
                );

                responder(resposta, 201, {
                    mensagem: 'Usuário cadastrado com sucesso!'
                });

                return true;
            }

            // PUT - Atualizar usuario
            if (requisicao.method === 'PUT') {

                if (id === requisicao.usuario.id &&
                    (perfil !== 'Administrador' || status !== 'Ativo')) {

                    responder(resposta, 400, {
                        mensagem: 'Você não pode remover seu próprio acesso.'
                    });

                    return true;
                }

                const [resultado] = await banco.execute(
                    `UPDATE usuarios
                     SET nome = ?, cpf = ?, email = ?, perfil = ?, status = ?
                     WHERE id = ? AND empresa_id = ?`,
                    [nome, cpf, email, perfil, status, id, empresaId]
                );

                if (resultado.affectedRows === 0) {

                    responder(resposta, 404, {
                        mensagem: 'Usuário não encontrado.'
                    });

                    return true;
                }

                // Encerrar sessoes do usuario alterado
                for (const [token, sessao] of sessoes) {

                    if (sessao.id === id) {
                        sessoes.delete(token);
                    }
                }

                responder(resposta, 200, {
                    mensagem: 'Usuário atualizado com sucesso!'
                });

                return true;
            }
        }

        // DELETE - Excluir usuario
        if (requisicao.method === 'DELETE' && id) {

            if (id === requisicao.usuario.id) {

                responder(resposta, 400, {
                    mensagem: 'Você não pode excluir sua própria conta.'
                });

                return true;
            }

            const [resultado] = await banco.execute(
                `DELETE FROM usuarios
                 WHERE id = ? AND empresa_id = ?`,
                [id, empresaId]
            );

            if (resultado.affectedRows === 0) {

                responder(resposta, 404, {
                    mensagem: 'Usuário não encontrado.'
                });

                return true;
            }

            // Encerrar sessoes do usuario excluido
            for (const [token, sessao] of sessoes) {

                if (sessao.id === id) {
                    sessoes.delete(token);
                }
            }

            responder(resposta, 200, {
                mensagem: 'Usuário excluído com sucesso!'
            });

            return true;
        }

        responder(resposta, 405, {
            mensagem: 'Método não permitido.'
        });

    } catch (erro) {

        if (erro.code === 'ER_ROW_IS_REFERENCED_2') {
            responder(resposta, 409, { mensagem: 'Usuario possui registros vinculados. Altere o status para Inativo.' });
        } else if (erro.code === 'ER_DUP_ENTRY') {

            responder(resposta, 409, {
                mensagem: 'CPF ou e-mail já cadastrado.'
            });

        } else if (erro instanceof SyntaxError) {

            responder(resposta, 400, {
                mensagem: 'Dados inválidos.'
            });

        } else {

            console.error(erro);

            responder(resposta, 500, {
                mensagem: 'Erro ao realizar operação.'
            });
        }
    }

    return true;
}

module.exports = rotasUsuarios;
