const db = require('../config/database');

// Enviar resposta
function responder(resposta, status, dados) {

    resposta.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8'
    });

    resposta.end(JSON.stringify(dados));
}

// Rotas de atendimentos
async function rotasAtendimentos(requisicao, resposta) {

    const metodo = requisicao.method;
    const rota = requisicao.url.split('?')[0];

    if (rota !== '/atendimentos' && !rota.startsWith('/atendimentos/')) {
        return false;
    }

    // Verificar sessão
    if (!requisicao.usuario) {

        responder(resposta, 401, {
            mensagem: 'Acesso não autorizado'
        });

        return true;
    }

    const empresaId = requisicao.usuario.empresa_id;
    const usuarioId = requisicao.usuario.id;
    const id = Number(rota.split('/')[2]);

    try {

        // Verificar profissional autorizado
        const [usuarios] = await db.query(
            `SELECT usuarios.id FROM usuarios
             INNER JOIN empresas ON empresas.id = usuarios.empresa_id
             WHERE usuarios.id = ?
             AND usuarios.empresa_id = ?
             AND usuarios.perfil = 'Médico'
             AND usuarios.status = 'Ativo'
             AND empresas.status = 'Ativo'`,
            [usuarioId, empresaId]
        );

        if (usuarios.length === 0) {

            responder(resposta, 403, {
                mensagem: 'Acesso ao prontuário não autorizado'
            });

            return true;
        }

        // Listar atendimentos
        if (metodo === 'GET' && rota === '/atendimentos') {

            const [atendimentos] = await db.query(
                `SELECT atendimentos.*, pacientes.nome AS paciente
                 FROM atendimentos
                 INNER JOIN pacientes
                 ON pacientes.id = atendimentos.paciente_id
                 WHERE atendimentos.empresa_id = ?
                 AND pacientes.empresa_id = ?
                 ORDER BY data_atendimento DESC`,
                [empresaId, empresaId]
            );

            responder(resposta, 200, atendimentos);

            return true;
        }

        // Buscar atendimento
        if (metodo === 'GET' && id > 0 &&
            rota === '/atendimentos/' + id) {

            const [atendimentos] = await db.query(
                `SELECT atendimentos.*, pacientes.nome AS paciente
                 FROM atendimentos
                 INNER JOIN pacientes
                 ON pacientes.id = atendimentos.paciente_id
                 WHERE atendimentos.id = ?
                 AND atendimentos.empresa_id = ?
                 AND pacientes.empresa_id = ?`,
                [id, empresaId, empresaId]
            );

            if (atendimentos.length === 0) {

                responder(resposta, 404, {
                    mensagem: 'Atendimento não encontrado'
                });

            } else {

                responder(resposta, 200, atendimentos[0]);

            }

            return true;
        }

        // Iniciar atendimento
        if (metodo === 'POST' && rota === '/atendimentos') {

            const dados = await receberDados(requisicao);

            if (!dados ||
                !Number.isInteger(dados.paciente_id) ||
                dados.paciente_id <= 0) {

                responder(resposta, 400, {
                    mensagem: 'Selecione um paciente válido'
                });

                return true;
            }

            // Verificar paciente da empresa
            const [pacientes] = await db.query(
                `SELECT id FROM pacientes
                 WHERE id = ? AND empresa_id = ?
                 AND status = 'Ativo'`,
                [dados.paciente_id, empresaId]
            );

            if (pacientes.length === 0) {

                responder(resposta, 404, {
                    mensagem: 'Paciente ativo não encontrado'
                });

                return true;
            }

            // Salvar atendimento
            const [resultado] = await db.query(
                `INSERT INTO atendimentos
                 (paciente_id, usuario_id, empresa_id)
                 VALUES (?, ?, ?)`,
                [dados.paciente_id, usuarioId, empresaId]
            );

            responder(resposta, 201, {
                id: resultado.insertId,
                mensagem: 'Atendimento iniciado com sucesso'
            });

            return true;
        }

        // Atualizar status
        if (metodo === 'PUT' && id > 0 &&
            rota === '/atendimentos/' + id) {

            const dados = await receberDados(requisicao);

            if (!dados || dados.status !== 'Finalizado') {

                responder(resposta, 400, {
                    mensagem: 'Status inválido'
                });

                return true;
            }

            const [resultado] = await db.query(
                `UPDATE atendimentos
                 SET status = ?
                 WHERE id = ?
                 AND empresa_id = ?
                 AND usuario_id = ?
                 AND status = 'Em andamento'`,
                [dados.status, id, empresaId, usuarioId]
            );

            if (resultado.affectedRows === 0) {

                responder(resposta, 404, {
                    mensagem: 'Atendimento em andamento não encontrado'
                });

            } else {

                responder(resposta, 200, {
                    mensagem: 'Atendimento finalizado com sucesso'
                });

            }

            return true;
        }

        responder(resposta, 404, {
            mensagem: 'Rota não encontrada'
        });

        return true;

    } catch (erro) {

        console.error(erro);

        responder(resposta, 500, {
            mensagem: 'Erro no servidor'
        });

        return true;
    }
}

// Receber dados
async function receberDados(requisicao) {

    let corpo = '';

    for await (const parte of requisicao) {

        corpo += parte;

        if (corpo.length > 20000) {
            return null;
        }
    }

    try {
        return JSON.parse(corpo);
    } catch {
        return null;
    }
}

module.exports = rotasAtendimentos;