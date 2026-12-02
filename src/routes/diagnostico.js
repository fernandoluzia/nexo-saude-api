const banco = require('../config/database');

// Enviar resposta
function responder(resposta, status, dados) {

    resposta.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8'
    });

    resposta.end(JSON.stringify(dados));
}

// Rotas de diagnostico
async function rotasDiagnostico(requisicao, resposta) {

    const metodo = requisicao.method;
    const rota = requisicao.url.split('?')[0];

    if (!rota.startsWith('/diagnostico/')) {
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
        rota !== '/diagnostico/' + atendimentoId) {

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

        // Buscar diagnostico
        if (metodo === 'GET') {

            const [diagnostico] = await banco.execute(
                `SELECT * FROM diagnostico
                 WHERE atendimento_id = ?`,
                [atendimentoId]
            );

            responder(resposta, 200, diagnostico[0] || null);

            return true;
        }

        // Salvar diagnostico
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

            // Campos do diagnostico
            const campos = [
                'hipotese_diagnostica',
                'cid_hipotese',
                'diagnostico_principal',
                'cid_principal',
                'situacao_diagnostico',
                'diagnosticos_secundarios',
                'cid_secundarios',
                'diagnosticos_diferenciais',
                'observacoes_clinicas'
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

            // Validar tamanho dos codigos CID
            if (
                (dados.cid_hipotese && dados.cid_hipotese.length > 20) ||
                (dados.cid_principal && dados.cid_principal.length > 20)
            ) {

                responder(resposta, 400, {
                    mensagem: 'Codigo CID muito longo'
                });

                return true;
            }

            // Validar tamanho da situacao
            if (dados.situacao_diagnostico &&
                dados.situacao_diagnostico.length > 100) {

                responder(resposta, 400, {
                    mensagem: 'Situacao do diagnostico muito longa'
                });

                return true;
            }

            const valores = [
                dados.hipotese_diagnostica || '',
                dados.cid_hipotese || '',
                dados.diagnostico_principal || '',
                dados.cid_principal || '',
                dados.situacao_diagnostico || '',
                dados.diagnosticos_secundarios || '',
                dados.cid_secundarios || '',
                dados.diagnosticos_diferenciais || '',
                dados.observacoes_clinicas || ''
            ];

            // Verificar se existe algum campo preenchido
            if (!valores.some(valor => valor.trim() !== '')) {

                responder(resposta, 400, {
                    mensagem: 'Preencha pelo menos um campo'
                });

                return true;
            }

            // Cadastrar diagnostico
            if (metodo === 'POST') {

                const [diagnostico] = await banco.execute(
                    `SELECT id FROM diagnostico
                     WHERE atendimento_id = ?`,
                    [atendimentoId]
                );

                if (diagnostico.length > 0) {

                    responder(resposta, 409, {
                        mensagem: 'Diagnostico ja cadastrado'
                    });

                    return true;
                }

                await banco.execute(
                    `INSERT INTO diagnostico (
                        atendimento_id,
                        hipotese_diagnostica,
                        cid_hipotese,
                        diagnostico_principal,
                        cid_principal,
                        situacao_diagnostico,
                        diagnosticos_secundarios,
                        cid_secundarios,
                        diagnosticos_diferenciais,
                        observacoes_clinicas
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [atendimentoId, ...valores]
                );

                responder(resposta, 201, {
                    mensagem: 'Diagnostico cadastrado com sucesso'
                });

                return true;
            }

            // Atualizar diagnostico
            if (metodo === 'PUT') {

                const [resultado] = await banco.execute(
                    `UPDATE diagnostico SET
                        hipotese_diagnostica = ?,
                        cid_hipotese = ?,
                        diagnostico_principal = ?,
                        cid_principal = ?,
                        situacao_diagnostico = ?,
                        diagnosticos_secundarios = ?,
                        cid_secundarios = ?,
                        diagnosticos_diferenciais = ?,
                        observacoes_clinicas = ?
                     WHERE atendimento_id = ?`,
                    [...valores, atendimentoId]
                );

                if (resultado.affectedRows === 0) {

                    responder(resposta, 404, {
                        mensagem: 'Diagnostico nao encontrado'
                    });

                } else {

                    responder(resposta, 200, {
                        mensagem: 'Diagnostico atualizado com sucesso'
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
                mensagem: 'Diagnostico ja cadastrado'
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

module.exports = rotasDiagnostico;