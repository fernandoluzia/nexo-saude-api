const banco = require('../config/database');

// Enviar resposta
function responder(resposta, status, dados) {
    resposta.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8'
    });

    resposta.end(JSON.stringify(dados));
}

// Rotas de consultas
async function rotasConsultas(requisicao, resposta) {

    const rota = requisicao.url.split('?')[0];

    if (
        rota !== '/consultas' &&
        rota !== '/consultas/medicos' &&
        !/^\/consultas\/[1-9]\d*$/.test(rota)
    ) {
        return false;
    }

    const id = Number(rota.split('/')[2]);
    const empresaId = requisicao.usuario.empresa_id;

    try {

        // GET - Buscar médicos
        if (rota === '/consultas/medicos') {

            if (requisicao.method !== 'GET') {

                responder(resposta, 405, {
                    mensagem: 'Método não permitido.'
                });

                return true;
            }

            const [medicos] = await banco.execute(
                `SELECT id, nome FROM usuarios
                WHERE empresa_id = ?
                AND perfil = 'Médico'
                AND status = 'Ativo'
                ORDER BY nome`,
                [empresaId]
            );

            responder(resposta, 200, medicos);

            return true;
        }

        // GET - Buscar consultas
        if (requisicao.method === 'GET') {

            let sql = `
                SELECT consultas.*,
                    pacientes.nome AS paciente,
                    usuarios.nome AS medico
                FROM consultas
                INNER JOIN pacientes
                    ON consultas.paciente_id = pacientes.id
                    AND pacientes.empresa_id = consultas.empresa_id
                INNER JOIN usuarios
                    ON consultas.medico_id = usuarios.id
                    AND usuarios.empresa_id = consultas.empresa_id
                WHERE consultas.empresa_id = ?
            `;

            const valores = [empresaId];

            if (id) {
                sql += ' AND consultas.id = ?';
                valores.push(id);
            }

            sql += ' ORDER BY data_consulta, horario';

            const [consultas] = await banco.execute(sql, valores);

            if (id) {

                if (consultas.length === 0) {
                    responder(resposta, 404, {
                        mensagem: 'Consulta não encontrada.'
                    });
                } else {
                    responder(resposta, 200, consultas[0]);
                }

            } else {
                responder(resposta, 200, consultas);
            }

            return true;
        }

        // Receber dados do POST e PUT
        if (
            (requisicao.method === 'POST' && rota === '/consultas') ||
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

            if (!dados || !dados.paciente_id || !dados.medico_id ||
                !dados.data_consulta || !dados.horario) {

                responder(resposta, 400, {
                    mensagem: 'Preencha os campos obrigatórios.'
                });

                return true;
            }

            const status = requisicao.method === 'POST'
                ? 'Agendada'
                : dados.status || 'Agendada';

            const statusPermitidos = [
                'Agendada',
                'Confirmada',
                'Realizada',
                'Cancelada'
            ];

            if (!statusPermitidos.includes(status)) {

                responder(resposta, 400, {
                    mensagem: 'Status inválido.'
                });

                return true;
            }

            // Verificar paciente
            const [pacientes] = await banco.execute(
                `SELECT id FROM pacientes
                WHERE id = ? AND empresa_id = ?
                AND status = 'Ativo'`,
                [dados.paciente_id, empresaId]
            );

            // Verificar medico
            const [medicos] = await banco.execute(
                `SELECT id FROM usuarios
                WHERE id = ? AND empresa_id = ?
                AND perfil = 'Médico'
                AND status = 'Ativo'`,
                [dados.medico_id, empresaId]
            );

            if (pacientes.length === 0 || medicos.length === 0) {

                responder(resposta, 400, {
                    mensagem: 'Paciente ou médico inválido.'
                });

                return true;
            }

            // Verificar horario
            if (status !== 'Cancelada') {

                const [horarios] = await banco.execute(
                    `SELECT id FROM consultas
                    WHERE empresa_id = ?
                    AND medico_id = ?
                    AND data_consulta = ?
                    AND horario = ?
                    AND status != 'Cancelada'
                    AND id != ?`,
                    [
                        empresaId,
                        dados.medico_id,
                        dados.data_consulta,
                        dados.horario,
                        id || 0
                    ]
                );

                if (horarios.length > 0) {

                    responder(resposta, 409, {
                        mensagem: 'Horário indisponível.'
                    });

                    return true;
                }
            }

            // POST - Agendar consulta
            if (requisicao.method === 'POST') {

                await banco.execute(
                    `INSERT INTO consultas
                    (empresa_id, paciente_id, medico_id,
                    data_consulta, horario, tipo, observacoes)
                    VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [
                        empresaId,
                        dados.paciente_id,
                        dados.medico_id,
                        dados.data_consulta,
                        dados.horario,
                        dados.tipo || null,
                        dados.observacoes || null
                    ]
                );

                responder(resposta, 201, {
                    mensagem: 'Consulta agendada com sucesso!'
                });

                return true;
            }

            // PUT - Atualizar consulta
            if (requisicao.method === 'PUT') {

                const [resultado] = await banco.execute(
                    `UPDATE consultas SET
                    paciente_id = ?,
                    medico_id = ?,
                    data_consulta = ?,
                    horario = ?,
                    tipo = ?,
                    status = ?,
                    observacoes = ?
                    WHERE id = ? AND empresa_id = ?`,
                    [
                        dados.paciente_id,
                        dados.medico_id,
                        dados.data_consulta,
                        dados.horario,
                        dados.tipo || null,
                        status,
                        dados.observacoes || null,
                        id,
                        empresaId
                    ]
                );

                if (resultado.affectedRows === 0) {

                    responder(resposta, 404, {
                        mensagem: 'Consulta não encontrada.'
                    });

                    return true;
                }

                responder(resposta, 200, {
                    mensagem: 'Consulta atualizada com sucesso!'
                });

                return true;
            }
        }

        // DELETE - Excluir consulta
        if (requisicao.method === 'DELETE' && id) {

            if (requisicao.usuario.perfil !== 'Administrador') {

                responder(resposta, 403, {
                    mensagem: 'Acesso não permitido.'
                });

                return true;
            }

            const [resultado] = await banco.execute(
                `DELETE FROM consultas
                WHERE id = ? AND empresa_id = ?`,
                [id, empresaId]
            );

            if (resultado.affectedRows === 0) {

                responder(resposta, 404, {
                    mensagem: 'Consulta não encontrada.'
                });

                return true;
            }

            responder(resposta, 200, {
                mensagem: 'Consulta excluída com sucesso!'
            });

            return true;
        }

        responder(resposta, 405, {
            mensagem: 'Método não permitido.'
        });

    } catch (erro) {

        if (erro instanceof SyntaxError) {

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

module.exports = rotasConsultas;