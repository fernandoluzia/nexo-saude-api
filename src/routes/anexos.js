const banco = require('../config/database');

// Limite de 5 MB por arquivo
const limiteArquivo = 5 * 1024 * 1024;

// Enviar resposta
function responder(resposta, status, dados) {

    resposta.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
    });

    resposta.end(JSON.stringify(dados));
}

// Rotas de anexos
async function rotasAnexos(requisicao, resposta) {

    const metodo = requisicao.method;
    const rota = requisicao.url.split('?')[0];

    if (!rota.startsWith('/anexos/')) {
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
    const anexoId = Number(rota.split('/')[3]);

    const rotaAnexos = '/anexos/' + atendimentoId;
    const rotaAnexo = rotaAnexos + '/' + anexoId;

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

        // Listar documentos anexados
        if (metodo === 'GET' && rota === rotaAnexos) {

            const [anexos] = await banco.execute(
                `SELECT anexos.id,
                 anexos.atendimento_id,
                 anexos.usuario_id,
                 anexos.nome_documento,
                 anexos.tipo_documento,
                 DATE_FORMAT(anexos.data_documento, '%Y-%m-%d')
                 AS data_documento,
                 anexos.nome_arquivo,
                 anexos.tipo_arquivo,
                 anexos.tamanho_arquivo,
                 anexos.descricao,
                 anexos.data_registro,
                 usuarios.nome AS medico
                 FROM anexos
                 INNER JOIN usuarios
                 ON usuarios.id = anexos.usuario_id
                 WHERE anexos.atendimento_id = ?
                 ORDER BY anexos.data_registro DESC`,
                [atendimentoId]
            );

            responder(resposta, 200, anexos);

            return true;
        }

        // Verificar permissao para adicionar ou excluir
        if (metodo === 'POST' || metodo === 'DELETE') {

            if (atendimento.usuario_id !== usuarioId) {

                responder(resposta, 403, {
                    mensagem: 'Somente o medico responsavel pode editar'
                });

                return true;
            }

            if (atendimento.status !== 'Em andamento') {

                responder(resposta, 400, {
                    mensagem: 'Atendimento ja finalizado'
                });

                return true;
            }
        }


        // Cadastrar documento
        if (metodo === 'POST' && rota === rotaAnexos) {

            const dados = await receberDados(requisicao);

            if (!dados || typeof dados !== 'object' ||
                Array.isArray(dados)) {

                responder(resposta, 400, {
                    mensagem: 'Dados invalidos'
                });

                return true;
            }

            // Validar campos
            const campos = [
                'nome_documento',
                'tipo_documento',
                'data_documento',
                'nome_arquivo',
                'descricao',
                'arquivo'
            ];

            for (const campo of campos) {

                if (dados[campo] !== undefined &&
                    typeof dados[campo] !== 'string') {

                    responder(resposta, 400, {
                        mensagem: 'Campo invalido: ' + campo
                    });

                    return true;
                }
            }

            const nomeDocumento = (dados.nome_documento || '').trim();
            const tipoDocumento = (dados.tipo_documento || '').trim();
            const nomeArquivo = (dados.nome_arquivo || '').trim();
            const descricao = (dados.descricao || '').trim();

            if (!nomeDocumento || !nomeArquivo || !dados.arquivo) {

                responder(resposta, 400, {
                    mensagem: 'Informe o nome e selecione um arquivo'
                });

                return true;
            }

            if (nomeDocumento.length > 200 ||
                tipoDocumento.length > 100 ||
                nomeArquivo.length > 255 ||
                descricao.length > 10000 ||
                /[\\/\x00-\x1f\x7f]/.test(nomeArquivo)) {

                responder(resposta, 400, {
                    mensagem: 'Informacoes do documento invalidas'
                });

                return true;
            }

            if (!validarData(dados.data_documento)) {

                responder(resposta, 400, {
                    mensagem: 'Data invalida'
                });

                return true;
            }

            // Converter Base64 para arquivo binario
            const conteudo = Buffer.from(dados.arquivo, 'base64');

            if (conteudo.toString('base64') !== dados.arquivo) {

                responder(resposta, 400, {
                    mensagem: 'Arquivo invalido'
                });

                return true;
            }

            if (conteudo.length === 0 ||
                conteudo.length > limiteArquivo) {

                responder(resposta, 400, {
                    mensagem: 'O arquivo deve ter ate 5 MB'
                });

                return true;
            }

            // Identificar o formato do arquivo
            const tipoArquivo = identificarArquivo(
                conteudo, nomeArquivo
            );

            if (!tipoArquivo) {

                responder(resposta, 400, {
                    mensagem: 'Formato de arquivo nao permitido'
                });

                return true;
            }

            // Salvar documento no banco
            const [resultado] = await banco.execute(
                `INSERT INTO anexos (
                    atendimento_id,
                    usuario_id,
                    nome_documento,
                    tipo_documento,
                    data_documento,
                    nome_arquivo,
                    tipo_arquivo,
                    tamanho_arquivo,
                    arquivo,
                    descricao
                )
                SELECT id, ?, ?, ?, ?, ?, ?, ?, ?, ?
                FROM atendimentos
                WHERE id = ?
                AND empresa_id = ?
                AND usuario_id = ?
                AND status = 'Em andamento'`,
                [
                    usuarioId,
                    nomeDocumento,
                    tipoDocumento,
                    dados.data_documento || null,
                    nomeArquivo,
                    tipoArquivo,
                    conteudo.length,
                    conteudo,
                    descricao,
                    atendimentoId,
                    empresaId,
                    usuarioId
                ]
            );

            if (resultado.affectedRows === 0) {

                responder(resposta, 409, {
                    mensagem: 'Atendimento indisponivel para edicao'
                });

                return true;
            }

            responder(resposta, 201, {
                id: resultado.insertId,
                mensagem: 'Anexo cadastrado com sucesso'
            });

            return true;
        }

        // Visualizar ou baixar documento
        if (metodo === 'GET' &&
            Number.isInteger(anexoId) &&
            anexoId > 0 &&
            (rota === rotaAnexo + '/visualizar' ||
             rota === rotaAnexo + '/baixar')) {

            const [anexos] = await banco.execute(
                `SELECT nome_arquivo, tipo_arquivo, arquivo
                 FROM anexos
                 WHERE id = ? AND atendimento_id = ?`,
                [anexoId, atendimentoId]
            );

            if (anexos.length === 0) {

                responder(resposta, 404, {
                    mensagem: 'Anexo nao encontrado'
                });

                return true;
            }

            const anexo = anexos[0];

            let disposicao = 'inline';

            if (rota === rotaAnexo + '/baixar') {

                disposicao = 'attachment';
            }

            const nomeSeguro = anexo.nome_arquivo.replace(
                /[^a-zA-Z0-9._-]/g, '_'
            );

            resposta.writeHead(200, {
                'Content-Type': anexo.tipo_arquivo,
                'Content-Length': anexo.arquivo.length,
                'Content-Disposition':
                    disposicao + '; filename="' + nomeSeguro + '"',
                'Cache-Control': 'no-store',
                'X-Content-Type-Options': 'nosniff',
                'Content-Security-Policy': "sandbox; default-src 'none'"
            });

            resposta.end(anexo.arquivo);

            return true;
        }

        // Excluir documento
        if (metodo === 'DELETE' &&
            Number.isInteger(anexoId) &&
            anexoId > 0 &&
            rota === rotaAnexo) {

            const [resultado] = await banco.execute(
                `DELETE anexos FROM anexos
                 INNER JOIN atendimentos
                 ON atendimentos.id = anexos.atendimento_id
                 WHERE anexos.id = ?
                 AND anexos.atendimento_id = ?
                 AND atendimentos.empresa_id = ?
                 AND atendimentos.usuario_id = ?
                 AND atendimentos.status = 'Em andamento'`,
                [anexoId, atendimentoId, empresaId, usuarioId]
            );

            if (resultado.affectedRows === 0) {

                responder(resposta, 404, {
                    mensagem: 'Anexo nao encontrado ou indisponivel'
                });

                return true;
            }

            responder(resposta, 200, {
                mensagem: 'Anexo excluido com sucesso'
            });

            return true;
        }


        responder(resposta, 404, {
            mensagem: 'Rota nao encontrada'
        });

        return true;

    } catch (erro) {

        console.error(erro.code || 'Erro na rota de anexos');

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

// Identificar formato pelo conteudo e extensao
function identificarArquivo(arquivo, nome) {

    nome = nome.toLowerCase();

    // Verificar PDF
    if (nome.endsWith('.pdf') &&
        arquivo.subarray(0, 5).toString() === '%PDF-') {

        return 'application/pdf';
    }

    // Verificar JPG ou JPEG
    if ((nome.endsWith('.jpg') ||
         nome.endsWith('.jpeg')) &&
        arquivo[0] === 255 &&
        arquivo[1] === 216 &&
        arquivo[2] === 255) {

        return 'image/jpeg';
    }

    // Verificar PNG
    if (nome.endsWith('.png') &&
        arquivo.subarray(0, 8).toString('hex') ===
        '89504e470d0a1a0a') {

        return 'image/png';
    }

    return null;
}

// Receber dados do documento
async function receberDados(requisicao) {

    const partes = [];
    let tamanho = 0;
    let excedeuLimite = false;

    // Limite da requisicao incluindo Base64
    const limiteRequisicao = 8 * 1024 * 1024;

    for await (const parte of requisicao) {

        tamanho += parte.length;

        if (tamanho > limiteRequisicao) {

            excedeuLimite = true;
            partes.length = 0;
        }

        if (!excedeuLimite) {

            partes.push(parte);
        }
    }

    if (excedeuLimite) {
        return null;
    }

    try {

        const corpo = Buffer.concat(partes).toString('utf8');

        return JSON.parse(corpo);

    } catch {

        return null;
    }
}

module.exports = rotasAnexos;
