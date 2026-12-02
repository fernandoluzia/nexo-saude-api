const banco = require('../config/database');

// Enviar resposta
function responder(resposta, status, dados) {

    resposta.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8'
    });

    resposta.end(JSON.stringify(dados));
}

// Rotas de exame fisico
async function rotasExameFisico(requisicao, resposta) {

    const metodo = requisicao.method;
    const rota = requisicao.url.split('?')[0];

    if (!rota.startsWith('/exame-fisico/')) {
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
        rota !== '/exame-fisico/' + atendimentoId) {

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

        // Buscar exame fisico
        if (metodo === 'GET') {

            const [exameFisico] = await banco.execute(
                `SELECT * FROM exame_fisico
                 WHERE atendimento_id = ?`,
                [atendimentoId]
            );

            responder(resposta, 200, exameFisico[0] || null);

            return true;
        }

        // Salvar exame fisico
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

            // Campos do exame fisico
            const campos = [
                'temperatura',
                'frequencia_cardiaca',
                'frequencia_respiratoria',
                'pressao_arterial',
                'saturacao_oxigenio',
                'peso',
                'estado_geral',
                'hidratacao',
                'cor_pele',
                'temperatura_pele',
                'tonus_muscular',
                'estado_nutricional',
                'cardiovascular',
                'respiratorio',
                'abdominal',
                'neurologico',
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

            // Validar tamanho dos sinais vitais
            for (const campo of campos.slice(0, 6)) {

                if (dados[campo] && dados[campo].length > 20) {

                    responder(resposta, 400, {
                        mensagem: 'Campo muito longo: ' + campo
                    });

                    return true;
                }
            }

            // Validar tamanho da avaliacao geral
            for (const campo of campos.slice(6, 12)) {

                if (dados[campo] && dados[campo].length > 100) {

                    responder(resposta, 400, {
                        mensagem: 'Campo muito longo: ' + campo
                    });

                    return true;
                }
            }

            const valores = [
                dados.temperatura || '',
                dados.frequencia_cardiaca || '',
                dados.frequencia_respiratoria || '',
                dados.pressao_arterial || '',
                dados.saturacao_oxigenio || '',
                dados.peso || '',
                dados.estado_geral || '',
                dados.hidratacao || '',
                dados.cor_pele || '',
                dados.temperatura_pele || '',
                dados.tonus_muscular || '',
                dados.estado_nutricional || '',
                dados.cardiovascular || '',
                dados.respiratorio || '',
                dados.abdominal || '',
                dados.neurologico || '',
                dados.observacoes_clinicas || ''
            ];

            // Verificar se existe algum campo preenchido
            if (!valores.some(valor => valor.trim() !== '')) {

                responder(resposta, 400, {
                    mensagem: 'Preencha pelo menos um campo'
                });

                return true;
            }

            // Cadastrar exame fisico
            if (metodo === 'POST') {

                const [exameFisico] = await banco.execute(
                    `SELECT id FROM exame_fisico
                     WHERE atendimento_id = ?`,
                    [atendimentoId]
                );

                if (exameFisico.length > 0) {

                    responder(resposta, 409, {
                        mensagem: 'Exame fisico ja cadastrado'
                    });

                    return true;
                }

                await banco.execute(
                    `INSERT INTO exame_fisico (
                        atendimento_id,
                        temperatura,
                        frequencia_cardiaca,
                        frequencia_respiratoria,
                        pressao_arterial,
                        saturacao_oxigenio,
                        peso,
                        estado_geral,
                        hidratacao,
                        cor_pele,
                        temperatura_pele,
                        tonus_muscular,
                        estado_nutricional,
                        cardiovascular,
                        respiratorio,
                        abdominal,
                        neurologico,
                        observacoes_clinicas
                    ) VALUES (
                        ?, ?, ?, ?, ?, ?,
                        ?, ?, ?, ?, ?, ?,
                        ?, ?, ?, ?, ?, ?
                    )`,
                    [atendimentoId, ...valores]
                );

                responder(resposta, 201, {
                    mensagem: 'Exame fisico cadastrado com sucesso'
                });

                return true;
            }

            // Atualizar exame fisico
            if (metodo === 'PUT') {

                const [resultado] = await banco.execute(
                    `UPDATE exame_fisico SET
                        temperatura = ?,
                        frequencia_cardiaca = ?,
                        frequencia_respiratoria = ?,
                        pressao_arterial = ?,
                        saturacao_oxigenio = ?,
                        peso = ?,
                        estado_geral = ?,
                        hidratacao = ?,
                        cor_pele = ?,
                        temperatura_pele = ?,
                        tonus_muscular = ?,
                        estado_nutricional = ?,
                        cardiovascular = ?,
                        respiratorio = ?,
                        abdominal = ?,
                        neurologico = ?,
                        observacoes_clinicas = ?
                     WHERE atendimento_id = ?`,
                    [...valores, atendimentoId]
                );

                if (resultado.affectedRows === 0) {

                    responder(resposta, 404, {
                        mensagem: 'Exame fisico nao encontrado'
                    });

                } else {

                    responder(resposta, 200, {
                        mensagem: 'Exame fisico atualizado com sucesso'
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
                mensagem: 'Exame fisico ja cadastrado'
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

module.exports = rotasExameFisico;