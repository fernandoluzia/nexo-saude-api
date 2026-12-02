const banco = require('../config/database');

// Enviar resposta
function responder(resposta, status, dados) {

    resposta.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8'
    });

    resposta.end(JSON.stringify(dados));
}

// Rotas de prescricao
async function rotasPrescricao(requisicao, resposta) {

    const metodo = requisicao.method;
    const rota = requisicao.url.split('?')[0];

    if (!rota.startsWith('/prescricao/')) {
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

    const partes = rota.split('/');
    const atendimentoId = Number(partes[2]);
    const medicamentoId = Number(partes[4]);

    const rotaPrescricao = '/prescricao/' + atendimentoId;
    const rotaMedicamentos = rotaPrescricao + '/medicamentos';

    // Verificar ID do atendimento
    if (!Number.isInteger(atendimentoId) || atendimentoId <= 0) {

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

        // Buscar prescricao
        const [prescricoes] = await banco.execute(
            `SELECT * FROM prescricao
             WHERE atendimento_id = ?`,
            [atendimentoId]
        );

        const prescricao = prescricoes[0];

        // Consultar prescricao e medicamentos
        if (metodo === 'GET' && rota === rotaPrescricao) {

            if (!prescricao) {

                responder(resposta, 200, null);

                return true;
            }

            const [medicamentos] = await banco.execute(
                `SELECT * FROM prescricao_medicamentos
                 WHERE prescricao_id = ?
                 ORDER BY id`,
                [prescricao.id]
            );

            prescricao.medicamentos = medicamentos;

            responder(resposta, 200, prescricao);

            return true;
        }

        // Verificar permissoes de alteracao
        if (metodo === 'POST' ||
            metodo === 'PUT' ||
            metodo === 'DELETE') {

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
        }

        // Criar ou atualizar prescricao
        if (rota === rotaPrescricao &&
            (metodo === 'POST' || metodo === 'PUT')) {

            const dados = await receberDados(requisicao);

            const campos = [
                'orientacoes_paciente',
                'cuidados_recomendacoes',
                'retorno_medico'
            ];

            if (!validarCampos(dados, campos)) {

                responder(resposta, 400, {
                    mensagem: 'Dados invalidos'
                });

                return true;
            }

            const valores = [
                dados.orientacoes_paciente || '',
                dados.cuidados_recomendacoes || '',
                dados.retorno_medico || ''
            ];

            if (valores[2].length > 100) {

                responder(resposta, 400, {
                    mensagem: 'Prazo de retorno muito longo'
                });

                return true;
            }

            // Cadastrar prescricao
            if (metodo === 'POST') {

                if (prescricao) {

                    responder(resposta, 409, {
                        mensagem: 'Prescricao ja cadastrada'
                    });

                    return true;
                }

                const [resultado] = await banco.execute(
                    `INSERT INTO prescricao (
                        atendimento_id,
                        orientacoes_paciente,
                        cuidados_recomendacoes,
                        retorno_medico
                    ) VALUES (?, ?, ?, ?)`,
                    [atendimentoId, ...valores]
                );

                responder(resposta, 201, {
                    id: resultado.insertId,
                    mensagem: 'Prescricao cadastrada com sucesso'
                });

                return true;
            }

            // Atualizar orientacoes
            if (!prescricao) {

                responder(resposta, 404, {
                    mensagem: 'Prescricao nao encontrada'
                });

                return true;
            }

            await banco.execute(
                `UPDATE prescricao SET
                    orientacoes_paciente = ?,
                    cuidados_recomendacoes = ?,
                    retorno_medico = ?
                 WHERE id = ?`,
                [...valores, prescricao.id]
            );

            responder(resposta, 200, {
                mensagem: 'Prescricao atualizada com sucesso'
            });

            return true;
        }

        // Verificar rota de medicamentos
        const adicionar = metodo === 'POST' &&
            rota === rotaMedicamentos;

        const editar = metodo === 'PUT' &&
            Number.isInteger(medicamentoId) &&
            medicamentoId > 0 &&
            rota === rotaMedicamentos + '/' + medicamentoId;

        const excluir = metodo === 'DELETE' &&
            Number.isInteger(medicamentoId) &&
            medicamentoId > 0 &&
            rota === rotaMedicamentos + '/' + medicamentoId;

        if (adicionar || editar || excluir) {

            if (!prescricao) {

                responder(resposta, 404, {
                    mensagem: 'Prescricao nao encontrada'
                });

                return true;
            }

            // Verificar medicamento da prescricao
            if (editar || excluir) {

                const [medicamentos] = await banco.execute(
                    `SELECT id FROM prescricao_medicamentos
                     WHERE id = ? AND prescricao_id = ?`,
                    [medicamentoId, prescricao.id]
                );

                if (medicamentos.length === 0) {

                    responder(resposta, 404, {
                        mensagem: 'Medicamento nao encontrado'
                    });

                    return true;
                }
            }

            // Excluir medicamento
            if (excluir) {

                const [resultado] = await banco.execute(
                    `DELETE FROM prescricao_medicamentos
                     WHERE id = ? AND prescricao_id = ?`,
                    [medicamentoId, prescricao.id]
                );

                if (resultado.affectedRows === 0) {

                    responder(resposta, 404, {
                        mensagem: 'Medicamento nao encontrado'
                    });

                    return true;
                }

                responder(resposta, 200, {
                    mensagem: 'Medicamento excluido com sucesso'
                });

                return true;
            }

            const dados = await receberDados(requisicao);

            const campos = [
                'nome_medicamento',
                'apresentacao',
                'concentracao',
                'dose',
                'via_administracao',
                'frequencia',
                'duracao',
                'quantidade'
            ];

            // Validar dados do medicamento
            if (!validarCampos(dados, campos)) {

                responder(resposta, 400, {
                    mensagem: 'Dados invalidos'
                });

                return true;
            }

            if (!dados.nome_medicamento ||
                !dados.nome_medicamento.trim()) {

                responder(resposta, 400, {
                    mensagem: 'Informe o nome do medicamento'
                });

                return true;
            }

            // Verificar tamanho dos campos
            for (const campo of campos) {

                const limite = campo === 'nome_medicamento'
                    ? 200 : 100;

                if (dados[campo] &&
                    dados[campo].length > limite) {

                    responder(resposta, 400, {
                        mensagem: 'Campo muito longo: ' + campo
                    });

                    return true;
                }
            }

            const valores = [
                dados.nome_medicamento.trim(),
                dados.apresentacao || '',
                dados.concentracao || '',
                dados.dose || '',
                dados.via_administracao || '',
                dados.frequencia || '',
                dados.duracao || '',
                dados.quantidade || ''
            ];

            // Adicionar medicamento
            if (adicionar) {

                const [resultado] = await banco.execute(
                    `INSERT INTO prescricao_medicamentos (
                        prescricao_id,
                        nome_medicamento,
                        apresentacao,
                        concentracao,
                        dose,
                        via_administracao,
                        frequencia,
                        duracao,
                        quantidade
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [prescricao.id, ...valores]
                );

                responder(resposta, 201, {
                    id: resultado.insertId,
                    mensagem: 'Medicamento adicionado com sucesso'
                });

                return true;
            }

            // Atualizar medicamento
            if (editar) {

                const [resultado] = await banco.execute(
                    `UPDATE prescricao_medicamentos SET
                        nome_medicamento = ?,
                        apresentacao = ?,
                        concentracao = ?,
                        dose = ?,
                        via_administracao = ?,
                        frequencia = ?,
                        duracao = ?,
                        quantidade = ?
                     WHERE id = ? AND prescricao_id = ?`,
                    [...valores, medicamentoId, prescricao.id]
                );

                if (resultado.affectedRows === 0) {

                    responder(resposta, 404, {
                        mensagem: 'Medicamento nao encontrado'
                    });

                    return true;
                }

                responder(resposta, 200, {
                    mensagem: 'Medicamento atualizado com sucesso'
                });

                return true;
            }
        }

        responder(resposta, 404, {
            mensagem: 'Rota nao encontrada'
        });

        return true;

    } catch (erro) {

        console.error(erro);

        if (erro.code === 'ER_DUP_ENTRY') {

            responder(resposta, 409, {
                mensagem: 'Prescricao ja cadastrada'
            });

            return true;
        }

        responder(resposta, 500, {
            mensagem: 'Erro interno no servidor'
        });

        return true;
    }
}

// Validar campos
function validarCampos(dados, campos) {

    if (!dados || typeof dados !== 'object' ||
        Array.isArray(dados)) {

        return false;
    }

    for (const campo of campos) {

        if (dados[campo] !== undefined &&
            typeof dados[campo] !== 'string') {

            return false;
        }
    }

    return true;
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

module.exports = rotasPrescricao;
