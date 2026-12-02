const banco = require('../config/database');

// Enviar resposta
function responder(resposta, status, dados) {

    resposta.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8'
    });

    resposta.end(JSON.stringify(dados));
}

// Receber dados enviados pelo frontend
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

// Validar campos recebidos
function validarCampos(dados, campos) {

    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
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

// Rotas de exames
async function rotasExames(requisicao, resposta) {

    const metodo = requisicao.method;
    const rota = requisicao.url.split('?')[0];

    if (!rota.startsWith('/exames/')) {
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
    const exameId = Number(partes[4]);

    const rotaPedido = '/exames/' + atendimentoId;
    const rotaItens = rotaPedido + '/itens';

    // Verificar ID do atendimento
    if (!Number.isInteger(atendimentoId) || atendimentoId <= 0) {

        responder(resposta, 400, {
            mensagem: 'Atendimento invalido'
        });

        return true;
    }

    try {

        // Verificar medico ativo e empresa ativa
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

        // Buscar atendimento da empresa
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

        // Buscar pedido de exames
        const [pedidos] = await banco.execute(
            `SELECT * FROM pedidos_exames
             WHERE atendimento_id = ?`,
            [atendimentoId]
        );

        const pedido = pedidos[0];

        // Consultar pedido e exames solicitados
        if (metodo === 'GET' && rota === rotaPedido) {

            if (!pedido) {

                responder(resposta, 200, null);

                return true;
            }

            const [exames] = await banco.execute(
                `SELECT *,
                 DATE_FORMAT(data_prevista, '%Y-%m-%d') AS data_prevista
                 FROM itens_exames
                 WHERE pedido_id = ?
                 ORDER BY id`,
                [pedido.id]
            );

            pedido.exames = exames;

            responder(resposta, 200, pedido);

            return true;
        }

        // Verificar permissoes de alteracao
        if (metodo === 'POST' ||
            metodo === 'PUT' ||
            metodo === 'DELETE') {

            // Somente o medico responsavel pode editar
            if (atendimento.usuario_id !== usuarioId) {

                responder(resposta, 403, {
                    mensagem: 'Somente o medico responsavel pode editar'
                });

                return true;
            }

            // Bloquear atendimento finalizado
            if (atendimento.status !== 'Em andamento') {

                responder(resposta, 400, {
                    mensagem: 'Atendimento ja finalizado'
                });

                return true;
            }
        }

        // Criar ou atualizar pedido
        if (rota === rotaPedido &&
            (metodo === 'POST' || metodo === 'PUT')) {

            const dados = await receberDados(requisicao);

            const campos = [
                'observacoes',
                'orientacoes_paciente'
            ];

            if (!validarCampos(dados, campos)) {

                responder(resposta, 400, {
                    mensagem: 'Dados invalidos'
                });

                return true;
            }

            const observacoes = dados.observacoes || '';
            const orientacoes = dados.orientacoes_paciente || '';

            // Criar pedido
            if (metodo === 'POST') {

                if (pedido) {

                    responder(resposta, 409, {
                        mensagem: 'Pedido ja cadastrado'
                    });

                    return true;
                }

                const [resultado] = await banco.execute(
                    `INSERT INTO pedidos_exames
                     (atendimento_id, observacoes, orientacoes_paciente)
                     VALUES (?, ?, ?)`,
                    [atendimentoId, observacoes, orientacoes]
                );

                responder(resposta, 201, {
                    id: resultado.insertId,
                    mensagem: 'Pedido criado com sucesso'
                });

                return true;
            }

            // Atualizar pedido
            if (!pedido) {

                responder(resposta, 404, {
                    mensagem: 'Pedido nao encontrado'
                });

                return true;
            }

            await banco.execute(
                `UPDATE pedidos_exames
                 SET observacoes = ?,
                     orientacoes_paciente = ?
                 WHERE id = ? AND atendimento_id = ?`,
                [observacoes, orientacoes, pedido.id, atendimentoId]
            );

            responder(resposta, 200, {
                mensagem: 'Pedido atualizado com sucesso'
            });

            return true;
        }

        // Identificar operacoes dos exames
        const adicionarExame =
            metodo === 'POST' && rota === rotaItens;

        const alterarExame =
            (metodo === 'PUT' || metodo === 'DELETE') &&
            Number.isInteger(exameId) &&
            exameId > 0 &&
            rota === rotaItens + '/' + exameId;

        if (adicionarExame || alterarExame) {

            // Verificar existencia do pedido
            if (!pedido) {

                responder(resposta, 404, {
                    mensagem: 'Pedido nao encontrado'
                });

                return true;
            }

            // Verificar se o exame pertence ao pedido
            if (alterarExame) {

                const [exames] = await banco.execute(
                    `SELECT id FROM itens_exames
                     WHERE id = ? AND pedido_id = ?`,
                    [exameId, pedido.id]
                );

                if (exames.length === 0) {

                    responder(resposta, 404, {
                        mensagem: 'Exame nao encontrado'
                    });

                    return true;
                }
            }

            // Excluir exame
            if (metodo === 'DELETE') {

                const [resultado] = await banco.execute(
                    `DELETE FROM itens_exames
                     WHERE id = ? AND pedido_id = ?
                     AND status = 'Solicitado'
                     AND COALESCE(resultado, '') = ''
                     AND COALESCE(laudo, '') = ''`,
                    [exameId, pedido.id]
                );

                if (resultado.affectedRows === 0) {

                    responder(resposta, 409, {
                        mensagem: 'Exame nao pode ser excluido'
                    });

                    return true;
                }

                responder(resposta, 200, {
                    mensagem: 'Exame excluido com sucesso'
                });

                return true;
            }

            // Receber dados do exame
            const dados = await receberDados(requisicao);

            const campos = [
                'nome_exame',
                'tipo_exame',
                'indicacao_clinica',
                'prioridade',
                'convenio_autorizacao',
                'data_prevista',
                'status',
                'resultado',
                'laudo'
            ];

            if (!validarCampos(dados, campos)) {

                responder(resposta, 400, {
                    mensagem: 'Dados invalidos'
                });

                return true;
            }

            const nome = (dados.nome_exame || '').trim();
            const tipo = dados.tipo_exame || '';
            const indicacao = dados.indicacao_clinica || '';
            const prioridade = dados.prioridade || 'Rotina';
            const convenio = dados.convenio_autorizacao || '';
            const dataPrevista = dados.data_prevista || null;
            const status = dados.status || 'Solicitado';
            const resultadoExame = dados.resultado || '';
            const laudo = dados.laudo || '';

            // Validar nome obrigatorio
            if (!nome) {

                responder(resposta, 400, {
                    mensagem: 'Informe o nome do exame'
                });

                return true;
            }

            // Validar tamanho dos campos
            if (nome.length > 200 ||
                tipo.length > 100 ||
                convenio.length > 150) {

                responder(resposta, 400, {
                    mensagem: 'Limite de caracteres excedido'
                });

                return true;
            }

            // Validar prioridade
            if (prioridade !== 'Rotina' &&
                prioridade !== 'Urgente') {

                responder(resposta, 400, {
                    mensagem: 'Prioridade invalida'
                });

                return true;
            }

            // Validar status
            const statusPermitidos = [
                'Solicitado',
                'Agendado',
                'Realizado',
                'Liberado',
                'Cancelado'
            ];

            if (!statusPermitidos.includes(status)) {

                responder(resposta, 400, {
                    mensagem: 'Status invalido'
                });

                return true;
            }

            // Validar data prevista
            if (dataPrevista) {

                const data = new Date(dataPrevista + 'T00:00:00Z');

                if (!/^\d{4}-\d{2}-\d{2}$/.test(dataPrevista) ||
                    Number.isNaN(data.getTime()) ||
                    data.toISOString().slice(0, 10) !== dataPrevista ||
                    Number(dataPrevista.slice(0, 4)) < 1000) {

                    responder(resposta, 400, {
                        mensagem: 'Data prevista invalida'
                    });

                    return true;
                }
            }

            // Adicionar exame
            if (metodo === 'POST') {

                const [resultado] = await banco.execute(
                    `INSERT INTO itens_exames
                     (pedido_id, nome_exame, tipo_exame,
                      indicacao_clinica, prioridade,
                      convenio_autorizacao, data_prevista,
                      status, resultado, laudo)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        pedido.id,
                        nome,
                        tipo,
                        indicacao,
                        prioridade,
                        convenio,
                        dataPrevista,
                        status,
                        resultadoExame,
                        laudo
                    ]
                );

                responder(resposta, 201, {
                    id: resultado.insertId,
                    mensagem: 'Exame adicionado com sucesso'
                });

                return true;
            }

            // Atualizar exame
            const [resultado] = await banco.execute(
                `UPDATE itens_exames
                 SET nome_exame = ?,
                     tipo_exame = ?,
                     indicacao_clinica = ?,
                     prioridade = ?,
                     convenio_autorizacao = ?,
                     data_prevista = ?,
                     status = ?,
                     resultado = ?,
                     laudo = ?
                 WHERE id = ? AND pedido_id = ?`,
                [
                    nome,
                    tipo,
                    indicacao,
                    prioridade,
                    convenio,
                    dataPrevista,
                    status,
                    resultadoExame,
                    laudo,
                    exameId,
                    pedido.id
                ]
            );

            if (resultado.affectedRows === 0) {

                responder(resposta, 404, {
                    mensagem: 'Exame nao encontrado'
                });

                return true;
            }

            responder(resposta, 200, {
                mensagem: 'Exame atualizado com sucesso'
            });

            return true;
        }

        // Rota inexistente
        responder(resposta, 404, {
            mensagem: 'Rota nao encontrada'
        });

        return true;

    } catch (erro) {

        if (erro.code === 'ER_DUP_ENTRY') {

            responder(resposta, 409, {
                mensagem: 'Pedido ja cadastrado'
            });

            return true;
        }

        console.error('Erro na rota de exames:', erro);

        responder(resposta, 500, {
            mensagem: 'Erro interno do servidor'
        });

        return true;
    }
}

module.exports = rotasExames;
