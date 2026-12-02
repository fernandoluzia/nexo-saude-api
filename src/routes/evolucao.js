const banco = require('../config/database');

// Enviar resposta
function responder(resposta, status, dados) {

    resposta.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8'
    });

    resposta.end(JSON.stringify(dados));
}

// Rotas de evolucao
async function rotasEvolucao(requisicao, resposta) {

    const metodo = requisicao.method;
    const rota = requisicao.url.split('?')[0];

    if (!rota.startsWith('/evolucao/')) {
        return false;
    }

    // Verificar sessao
    if (!requisicao.usuario) {

        responder(resposta, 401, {
            mensagem: 'Acesso nao autorizado'
        });

        return true;
    }

    const empresaId = requisicao.usuario.empresa_id;
    const usuarioId = requisicao.usuario.id;
    const atendimentoId = Number(rota.split('/')[2]);

    const rotaEvolucao = '/evolucao/' + atendimentoId;
    const rotaHistorico = rotaEvolucao + '/historico';

    // Verificar ID do atendimento
    if (!Number.isInteger(atendimentoId) ||
        atendimentoId <= 0) {

        responder(resposta, 400, {
            mensagem: 'Atendimento invalido'
        });

        return true;
    }

    try {

        // Verificar profissional autorizado
        const [usuarios] = await banco.execute(
            `SELECT usuarios.id FROM usuarios
             INNER JOIN empresas
             ON empresas.id = usuarios.empresa_id
             WHERE usuarios.id = ?
             AND usuarios.empresa_id = ?
             AND usuarios.perfil = 'Médico'
             AND usuarios.status = 'Ativo'
             AND empresas.status = 'Ativo'`,
            [usuarioId, empresaId]
        );

        if (usuarios.length === 0) {

            responder(resposta, 403, {
                mensagem: 'Acesso nao autorizado'
            });

            return true;
        }

        // Verificar atendimento da empresa
        const [atendimentos] = await banco.execute(
            `SELECT * FROM atendimentos
             WHERE id = ? AND empresa_id = ?`,
            [atendimentoId, empresaId]
        );

        if (atendimentos.length === 0) {

            responder(resposta, 404, {
                mensagem: 'Atendimento nao encontrado'
            });

            return true;
        }

        const atendimento = atendimentos[0];

        // Buscar historico de evolucoes do paciente
        if (metodo === 'GET' && rota === rotaHistorico) {

            const [historico] = await banco.execute(
                `SELECT evolucao.*,
                 DATE_FORMAT(evolucao.data_atendimento, '%Y-%m-%d')
                 AS data_atendimento,
                 TIME_FORMAT(evolucao.horario, '%H:%i')
                 AS horario,
                 DATE_FORMAT(evolucao.previsao_retorno, '%Y-%m-%d')
                 AS previsao_retorno,
                 usuarios.nome AS medico
                 FROM evolucao
                 INNER JOIN atendimentos
                 ON atendimentos.id = evolucao.atendimento_id
                 INNER JOIN usuarios
                 ON usuarios.id = atendimentos.usuario_id
                 WHERE atendimentos.paciente_id = ?
                 AND atendimentos.empresa_id = ?
                 AND atendimentos.id <> ?
                 ORDER BY evolucao.data_registro DESC`,
                [
                    atendimento.paciente_id,
                    empresaId,
                    atendimentoId
                ]
            );

            responder(resposta, 200, historico);

            return true;
        }

        // Buscar evolucao atual
        if (metodo === 'GET' && rota === rotaEvolucao) {

            const [evolucao] = await banco.execute(
                `SELECT *,
                 DATE_FORMAT(data_atendimento, '%Y-%m-%d')
                 AS data_atendimento,
                 TIME_FORMAT(horario, '%H:%i')
                 AS horario,
                 DATE_FORMAT(previsao_retorno, '%Y-%m-%d')
                 AS previsao_retorno
                 FROM evolucao
                 WHERE atendimento_id = ?`,
                [atendimentoId]
            );

            responder(resposta, 200, evolucao[0] || null);

            return true;
        }

        // Salvar evolucao
        if (rota === rotaEvolucao &&
            (metodo === 'POST' || metodo === 'PUT')) {

            // Verificar medico responsavel
            if (atendimento.usuario_id !== usuarioId) {

                responder(resposta, 403, {
                    mensagem: 'Somente o medico responsavel pode editar'
                });

                return true;
            }

            // Verificar status do atendimento
            if (atendimento.status !== 'Em andamento') {

                responder(resposta, 400, {
                    mensagem: 'Atendimento ja finalizado'
                });

                return true;
            }

            const dados = await receberDados(requisicao);

            if (!dados || typeof dados !== 'object' ||
                Array.isArray(dados)) {

                responder(resposta, 400, {
                    mensagem: 'Dados invalidos'
                });

                return true;
            }

            // Campos da evolucao
            const campos = [
                'data_atendimento',
                'horario',
                'tipo_atendimento',
                'estado_clinico',
                'evolucao_sintomas',
                'resposta_tratamento',
                'intercorrencias',
                'resultados_exames',
                'interpretacao_clinica',
                'conduta_adotada',
                'alteracoes_tratamento',
                'orientacoes_paciente',
                'plano_terapeutico',
                'previsao_retorno',
                'observacoes_adicionais'
            ];

            // Validar campos
            for (const campo of campos) {

                if (dados[campo] !== undefined &&
                    typeof dados[campo] !== 'string') {

                    responder(resposta, 400, {
                        mensagem: 'Campo invalido: ' + campo
                    });

                    return true;
                }
            }

            // Validar tipo de atendimento
            if (dados.tipo_atendimento &&
                dados.tipo_atendimento.length > 100) {

                responder(resposta, 400, {
                    mensagem: 'Tipo de atendimento muito longo'
                });

                return true;
            }

            // Validar datas
            if (!validarData(dados.data_atendimento) ||
                !validarData(dados.previsao_retorno)) {

                responder(resposta, 400, {
                    mensagem: 'Data invalida'
                });

                return true;
            }

            // Validar horario
            if (dados.horario &&
                !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(dados.horario)) {

                responder(resposta, 400, {
                    mensagem: 'Horario invalido'
                });

                return true;
            }

            // Verificar se existe algum campo preenchido
            if (!campos.some(campo =>
                (dados[campo] || '').trim() !== '')) {

                responder(resposta, 400, {
                    mensagem: 'Preencha pelo menos um campo'
                });

                return true;
            }

            // Organizar valores
            const valores = [
                dados.data_atendimento || null,
                dados.horario || null,
                dados.tipo_atendimento || '',
                dados.estado_clinico || '',
                dados.evolucao_sintomas || '',
                dados.resposta_tratamento || '',
                dados.intercorrencias || '',
                dados.resultados_exames || '',
                dados.interpretacao_clinica || '',
                dados.conduta_adotada || '',
                dados.alteracoes_tratamento || '',
                dados.orientacoes_paciente || '',
                dados.plano_terapeutico || '',
                dados.previsao_retorno || null,
                dados.observacoes_adicionais || ''
            ];

            // Cadastrar evolucao
            if (metodo === 'POST') {

                const [evolucao] = await banco.execute(
                    `SELECT id FROM evolucao
                     WHERE atendimento_id = ?`,
                    [atendimentoId]
                );

                if (evolucao.length > 0) {

                    responder(resposta, 409, {
                        mensagem: 'Evolucao ja cadastrada'
                    });

                    return true;
                }

                await banco.execute(
                    `INSERT INTO evolucao (
                        atendimento_id,
                        data_atendimento,
                        horario,
                        tipo_atendimento,
                        estado_clinico,
                        evolucao_sintomas,
                        resposta_tratamento,
                        intercorrencias,
                        resultados_exames,
                        interpretacao_clinica,
                        conduta_adotada,
                        alteracoes_tratamento,
                        orientacoes_paciente,
                        plano_terapeutico,
                        previsao_retorno,
                        observacoes_adicionais
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?,
                              ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [atendimentoId, ...valores]
                );

                responder(resposta, 201, {
                    mensagem: 'Evolucao cadastrada com sucesso'
                });

                return true;
            }

            // Atualizar evolucao
            if (metodo === 'PUT') {

                const [resultado] = await banco.execute(
                    `UPDATE evolucao SET
                        data_atendimento = ?,
                        horario = ?,
                        tipo_atendimento = ?,
                        estado_clinico = ?,
                        evolucao_sintomas = ?,
                        resposta_tratamento = ?,
                        intercorrencias = ?,
                        resultados_exames = ?,
                        interpretacao_clinica = ?,
                        conduta_adotada = ?,
                        alteracoes_tratamento = ?,
                        orientacoes_paciente = ?,
                        plano_terapeutico = ?,
                        previsao_retorno = ?,
                        observacoes_adicionais = ?
                     WHERE atendimento_id = ?`,
                    [...valores, atendimentoId]
                );

                if (resultado.affectedRows === 0) {

                    responder(resposta, 404, {
                        mensagem: 'Evolucao nao encontrada'
                    });

                } else {

                    responder(resposta, 200, {
                        mensagem: 'Evolucao atualizada com sucesso'
                    });
                }

                return true;
            }
        }

        responder(resposta, 404, {
            mensagem: 'Rota nao encontrada'
        });

        return true;

    } catch (erro) {

        console.error(erro.code || 'Erro na rota de evolucao');

        if (erro.code === 'ER_DUP_ENTRY') {

            responder(resposta, 409, {
                mensagem: 'Evolucao ja cadastrada'
            });

            return true;
        }

        responder(resposta, 500, {
            mensagem: 'Erro interno no servidor'
        });

        return true;
    }
}

// Validar data
function validarData(valor) {

    if (!valor) {
        return true;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
        return false;
    }

    if (Number(valor.slice(0, 4)) < 1000) {
        return false;
    }

    const data = new Date(valor + 'T00:00:00Z');

    return !Number.isNaN(data.getTime()) &&
        data.toISOString().slice(0, 10) === valor;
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

module.exports = rotasEvolucao;
