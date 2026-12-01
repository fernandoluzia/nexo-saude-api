const banco = require('../config/database');

// Enviar resposta
function responder(resposta, status, dados) {

    resposta.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8'
    });

    resposta.end(JSON.stringify(dados));
}

// Rotas de anamnese
async function rotasAnamnese(requisicao, resposta) {

    const metodo = requisicao.method;
    const rota = requisicao.url.split('?')[0];

    if (!rota.startsWith('/anamnese/')) {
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

    // Verificar ID do atendimento
    if (!Number.isInteger(atendimentoId) ||
        atendimentoId <= 0 ||
        rota !== '/anamnese/' + atendimentoId) {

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

        // Buscar anamnese
        if (metodo === 'GET') {

            const [anamnese] = await banco.execute(
                `SELECT * FROM anamnese
                 WHERE atendimento_id = ?`,
                [atendimentoId]
            );

            responder(resposta, 200, anamnese[0] || null);

            return true;
        }

        // Salvar anamnese
        if (metodo === 'POST' || metodo === 'PUT') {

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

            // Campos da anamnese
            const campos = [
                'queixa_principal',
                'duracao',
                'historia_doenca_atual',
                'antecedentes_pessoais',
                'antecedentes_familiares',
                'habitos_vida',
                'revisao_sistemas',
                'observacoes'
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

            if (!dados.queixa_principal ||
                !dados.queixa_principal.trim()) {

                responder(resposta, 400, {
                    mensagem: 'Informe a queixa principal'
                });

                return true;
            }

            if (dados.duracao && dados.duracao.length > 100) {

                responder(resposta, 400, {
                    mensagem: 'Duracao muito longa'
                });

                return true;
            }

            const valores = [
                dados.queixa_principal || '',
                dados.duracao || '',
                dados.historia_doenca_atual || '',
                dados.antecedentes_pessoais || '',
                dados.antecedentes_familiares || '',
                dados.habitos_vida || '',
                dados.revisao_sistemas || '',
                dados.observacoes || ''
            ];

            // Cadastrar anamnese
            if (metodo === 'POST') {

                const [anamnese] = await banco.execute(
                    `SELECT id FROM anamnese
                     WHERE atendimento_id = ?`,
                    [atendimentoId]
                );

                if (anamnese.length > 0) {

                    responder(resposta, 409, {
                        mensagem: 'Anamnese ja cadastrada'
                    });

                    return true;
                }

                await banco.execute(
                    `INSERT INTO anamnese (
                        atendimento_id,
                        queixa_principal,
                        duracao,
                        historia_doenca_atual,
                        antecedentes_pessoais,
                        antecedentes_familiares,
                        habitos_vida,
                        revisao_sistemas,
                        observacoes
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [atendimentoId, ...valores]
                );

                responder(resposta, 201, {
                    mensagem: 'Anamnese cadastrada com sucesso'
                });

                return true;
            }

            // Atualizar anamnese
            if (metodo === 'PUT') {

                const [resultado] = await banco.execute(
                    `UPDATE anamnese SET
                        queixa_principal = ?,
                        duracao = ?,
                        historia_doenca_atual = ?,
                        antecedentes_pessoais = ?,
                        antecedentes_familiares = ?,
                        habitos_vida = ?,
                        revisao_sistemas = ?,
                        observacoes = ?
                     WHERE atendimento_id = ?`,
                    [...valores, atendimentoId]
                );

                if (resultado.affectedRows === 0) {

                    responder(resposta, 404, {
                        mensagem: 'Anamnese nao encontrada'
                    });

                } else {

                    responder(resposta, 200, {
                        mensagem: 'Anamnese atualizada com sucesso'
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

        console.error(erro);

        if (erro.code === 'ER_DUP_ENTRY') {

            responder(resposta, 409, {
                mensagem: 'Anamnese ja cadastrada'
            });

            return true;
        }

        responder(resposta, 500, {
            mensagem: 'Erro interno no servidor'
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

module.exports = rotasAnamnese;
