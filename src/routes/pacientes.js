const db = require('../config/database');

// Enviar resposta
function responder(resposta, status, dados) {
    resposta.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8'
    });

    resposta.end(JSON.stringify(dados));
}

async function rotasPacientes(requisicao, resposta) {

    const metodo = requisicao.method;
    const rota = requisicao.url.split('?')[0];

    if (rota !== '/pacientes' && !rota.startsWith('/pacientes/')) {
        return false;
    }

    if (!requisicao.usuario) {
        responder(resposta, 401, { mensagem: 'Acesso não autorizado' });
        return true;
    }

    const empresaId = requisicao.usuario.empresa_id;
    const perfil = requisicao.usuario.perfil;
    const id = Number(rota.split('/')[2]);

    try {

        // Listar pacientes
        if (metodo === 'GET' && rota === '/pacientes') {

            const [pacientes] = await db.query(
                'SELECT * FROM pacientes WHERE empresa_id = ? ORDER BY nome',
                [empresaId]
            );

            responder(resposta, 200, pacientes);
            return true;
        }

        // Buscar paciente
        if (metodo === 'GET' && id > 0) {

            const [pacientes] = await db.query(
                'SELECT * FROM pacientes WHERE id = ? AND empresa_id = ?',
                [id, empresaId]
            );

            if (pacientes.length === 0) {
                responder(resposta, 404, { mensagem: 'Paciente não encontrado' });
            } else {
                responder(resposta, 200, pacientes[0]);
            }

            return true;
        }

        // Cadastrar e atualizar
        if ((metodo === 'POST' && rota === '/pacientes') ||
            (metodo === 'PUT' && id > 0)) {

            const dados = await receberDados(requisicao);

            if (!validarPaciente(dados)) {
                responder(resposta, 400, { mensagem: 'Informe dados válidos' });
                return true;
            }

            const paciente = prepararPaciente(dados);

            if (metodo === 'POST') {

                paciente.empresa_id = empresaId;

                const [resultado] = await db.query(
                    'INSERT INTO pacientes SET ?',
                    [paciente]
                );

                responder(resposta, 201, {
                    id: resultado.insertId,
                    mensagem: 'Paciente cadastrado com sucesso'
                });

            } else {

                const [resultado] = await db.query(
                    'UPDATE pacientes SET ? WHERE id = ? AND empresa_id = ?',
                    [paciente, id, empresaId]
                );

                if (resultado.affectedRows === 0) {
                    responder(resposta, 404, { mensagem: 'Paciente não encontrado' });
                } else {
                    responder(resposta, 200, { mensagem: 'Paciente atualizado com sucesso' });
                }
            }

            return true;
        }

        // Excluir paciente
        if (metodo === 'DELETE' && id > 0) {

            if (perfil !== 'Administrador') {
                responder(resposta, 403, { mensagem: 'Exclusão não autorizada' });
                return true;
            }

            const [resultado] = await db.query(
                'DELETE FROM pacientes WHERE id = ? AND empresa_id = ?',
                [id, empresaId]
            );

            if (resultado.affectedRows === 0) {
                responder(resposta, 404, { mensagem: 'Paciente não encontrado' });
            } else {
                responder(resposta, 200, { mensagem: 'Paciente excluído com sucesso' });
            }

            return true;
        }

    } catch (erro) {

        if (erro.code === 'ER_ROW_IS_REFERENCED_2') {
            responder(resposta, 409, { mensagem: 'Paciente possui registros vinculados. Utilize a opcao de inativar.' });
        } else if (erro.code === 'ER_DUP_ENTRY') {
            responder(resposta, 409, { mensagem: 'CPF já cadastrado' });
        } else {
            console.error(erro);
            responder(resposta, 500, { mensagem: 'Erro no servidor' });
        }

        return true;
    }

    return false;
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

// Validar dados
function validarPaciente(dados) {

    if (!dados ||
        typeof dados.nome !== 'string' ||
        !dados.nome.trim() ||
        dados.nome.trim().length > 150 ||
        typeof dados.telefone !== 'string' ||
        !dados.telefone.trim() ||
        dados.telefone.trim().length > 20) {
        return false;
    }

    const campos = {
        servico: 100,
        cpf: 14,
        convenio: 100,
        email: 150,
        endereco: 255,
        data_nascimento: 10,
        sexo: 20,
        cep: 9,
        rua: 150,
        numero: 20,
        complemento: 100,
        bairro: 100,
        cidade: 100,
        estado: 2,
        nome_emergencia: 150,
        parentesco: 50,
        telefone_emergencia: 20
    };

    for (const campo in campos) {
        if (dados[campo] != null &&
            (typeof dados[campo] !== 'string' ||
            dados[campo].trim().length > campos[campo])) {
            return false;
        }
    }

    if (dados.status && !['Ativo', 'Inativo'].includes(dados.status)) {
        return false;
    }

    if (dados.cpf &&
        !/^\d{11}$|^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(dados.cpf.trim())) {
        return false;
    }

    if (dados.data_nascimento) {
        const data = dados.data_nascimento;
        const dataValida = new Date(data + 'T00:00:00Z');

        if (!/^\d{4}-\d{2}-\d{2}$/.test(data) ||
            isNaN(dataValida.getTime()) ||
            dataValida.toISOString().slice(0, 10) !== data) {
            return false;
        }
    }

    return true;
}

// Organizar dados
function prepararPaciente(dados) {

    return {
        nome: dados.nome.trim(),
        telefone: dados.telefone.trim(),
        servico: dados.servico?.trim() || null,
        cpf: dados.cpf?.replace(/\D/g, '') || null,
        convenio: dados.convenio?.trim() || null,
        status: dados.status || 'Ativo',
        data_nascimento: dados.data_nascimento || null,
        email: dados.email?.trim() || null,
        endereco: dados.endereco?.trim() || null,
        sexo: dados.sexo?.trim() || null,
        cep: dados.cep?.trim() || null,
        rua: dados.rua?.trim() || null,
        numero: dados.numero?.trim() || null,
        complemento: dados.complemento?.trim() || null,
        bairro: dados.bairro?.trim() || null,
        cidade: dados.cidade?.trim() || null,
        estado: dados.estado?.trim().toUpperCase() || null,
        nome_emergencia: dados.nome_emergencia?.trim() || null,
        parentesco: dados.parentesco?.trim() || null,
        telefone_emergencia: dados.telefone_emergencia?.trim() || null
    };
}

module.exports = rotasPacientes;
