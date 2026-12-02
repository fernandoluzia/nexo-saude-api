// Identificar atendimento
const parametros = new URLSearchParams(window.location.search);
const atendimentoId = Number(parametros.get('id'));

// Identificar botoes
const botaoAdicionar = document.getElementById('botao-adicionar');
const botaoSalvar = document.getElementById('botao-salvar');
const botaoLimpar = document.getElementById('botao-limpar');

// Campos dos exames
const camposExame = [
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

// Campos das orientacoes
const camposOrientacao = [
    'observacoes',
    'orientacoes_paciente'
];

// Controle da pedido
let medicoConectado = null;
let pedidoExiste = false;
let podeEditar = false;
let exameEditando = null;
let exames = [];
let salvando = false;

// Manter atendimento nas abas
function configurarAbas() {

    const abas = document.querySelectorAll('.abas a');

    if (Number.isInteger(atendimentoId) && atendimentoId > 0) {

        for (const aba of abas) {

            aba.href = aba.getAttribute('href') + '?id=' + atendimentoId;
        }
    }
}

// Bloquear ou liberar campos
function bloquearCampos(bloqueado) {

    for (const campo of camposExame) {

        document.getElementById(campo).readOnly = bloqueado;
    }

    for (const campo of camposOrientacao) {

        document.getElementById(campo).readOnly = bloqueado;
    }

    botaoAdicionar.disabled = bloqueado;
    botaoSalvar.disabled = bloqueado;
    botaoLimpar.disabled = bloqueado;

    const botoes = document.querySelectorAll('#lista-exames button');

    for (const botao of botoes) {

        botao.disabled = bloqueado || botao.dataset.protegido === 'true';
    }
}

// Carregar medico conectado
async function carregarMedico() {

    const resposta = await fetch('/sessao');

    if (!resposta.ok) {

        window.location.href = 'login.html';

        return false;
    }

    medicoConectado = await resposta.json();

    document.getElementById('nome-medico').textContent =
        medicoConectado.nome;

    document.getElementById('dados-medico').textContent =
        medicoConectado.perfil;

    return true;
}

// Calcular idade do paciente
function calcularIdade(nascimento) {

    if (!nascimento) {

        return 'Idade nao informada';
    }

    const hoje = new Date();
    const data = new Date(nascimento);

    if (isNaN(data.getTime())) {

        return 'Idade nao informada';
    }

    let idade = hoje.getFullYear() - data.getFullYear();

    const mes = hoje.getMonth() - data.getMonth();

    if (mes < 0 ||
        (mes === 0 && hoje.getDate() < data.getDate())) {

        idade--;
    }

    if (idade < 0) {

        return 'Idade nao informada';
    }

    if (idade === 0) {

        return 'Menor de 1 ano';
    }

    return idade + ' anos';
}

// Carregar paciente
async function carregarPaciente(pacienteId, status) {

    const resposta = await fetch('/pacientes/' + pacienteId);

    if (!resposta.ok) {

        throw new Error('Nao foi possivel carregar o paciente');
    }

    const paciente = await resposta.json();

    document.getElementById('nome-paciente').textContent =
        paciente.nome;

    document.getElementById('dados-paciente').textContent =
        calcularIdade(paciente.data_nascimento) + ' | ' +
        (paciente.sexo || 'Nao informado') + ' | ' + status;

    document.getElementById('prontuario-paciente').textContent =
        'Paciente: ' + paciente.id;

    document.getElementById('convenio-paciente').textContent =
        'Convênio: ' + (paciente.convenio || 'Nao informado');
}

// Carregar atendimento
async function carregarAtendimento() {

    if (!Number.isInteger(atendimentoId) || atendimentoId <= 0) {

        throw new Error('Atendimento nao informado');
    }

    const resposta = await fetch('/atendimentos/' + atendimentoId);

    if (!resposta.ok) {

        throw new Error('Atendimento indisponivel');
    }

    const atendimento = await resposta.json();

    await carregarPaciente(
        atendimento.paciente_id,
        atendimento.status
    );

    // Verificar permissao de edicao
    podeEditar =
        medicoConectado.perfil === 'Médico' &&
        medicoConectado.id === atendimento.usuario_id &&
        atendimento.status === 'Em andamento';
}

// Realizar requisicoes da pedido
async function requisitar(rota, metodo, dados) {

    const opcoes = {
        method: metodo
    };

    if (dados !== undefined) {

        opcoes.headers = {
            'Content-Type': 'application/json'
        };

        opcoes.body = JSON.stringify(dados);
    }

    const resposta = await fetch(rota, opcoes);

    if (resposta.status === 401) {

        podeEditar = false;

        bloquearCampos(true);

        window.location.href = 'login.html';

        throw new Error('Sessao encerrada');
    }

    const resultado = await resposta.json();

    if (!resposta.ok) {

        if (resposta.status === 403 ||
            resposta.status === 404 ||
            resposta.status === 409 ||
            resultado.mensagem === 'Atendimento ja finalizado') {

            podeEditar = false;

            bloquearCampos(true);
        }

        throw new Error(
            resultado.mensagem || 'Erro na requisicao'
        );
    }

    return resultado;
}

// Carregar pedido
async function carregarPedido() {

    const pedido = await requisitar(
        '/exames/' + atendimentoId,
        'GET'
    );

    pedidoExiste = pedido !== null;

    exames = pedido
        ? pedido.exames : [];

    for (const campo of camposOrientacao) {

        document.getElementById(campo).value =
            pedido ? pedido[campo] || '' : '';
    }

    exibirExames();
}

// Atualizar somente a lista de exames
async function atualizarExames() {

    const pedido = await requisitar(
        '/exames/' + atendimentoId,
        'GET'
    );

    if (!pedido) {

        throw new Error('Pedido nao encontrado');
    }

    exames = pedido.exames;

    exibirExames();
}

// Exibir exames cadastrados
function exibirExames() {

    const lista = document.getElementById('lista-exames');
    const resumo = document.getElementById('resumo-exames');

    lista.textContent = '';

    if (exames.length === 0) {

        lista.textContent = 'Nenhum exame solicitado.';

        resumo.textContent = 'Nenhum exame solicitado.';

        return;
    }

    const nomes = [];

    for (const exame of exames) {

        const cartao = document.createElement('div');
        cartao.className = 'sistema-exame';

        const titulo = document.createElement('h3');
        titulo.textContent = exame.nome_exame;

        cartao.appendChild(titulo);

        nomes.push(exame.nome_exame);

        // Exibir informacoes do exame
        const rotulos = [
            'Tipo',
            'Indicação clínica',
            'Prioridade',
            'Convênio / Autorização',
            'Data prevista',
            'Status',
            'Resultado',
            'Laudo'
        ];

        for (let i = 1; i < camposExame.length; i++) {

            const campo = camposExame[i];

            if (exame[campo]) {

                const texto = document.createElement('p');

                texto.textContent =
                    rotulos[i - 1] + ': ' + exame[campo];

                cartao.appendChild(texto);
            }
        }

        // Criar botoes de edicao e exclusao
        const acoes = document.createElement('div');
        acoes.className = 'acoes-exame';

        const editar = document.createElement('button');
        editar.className = 'botao-limpar';
        editar.textContent = 'Editar';
        editar.disabled = !podeEditar || salvando;

        editar.addEventListener('click', function () {

            editarExame(exame);
        });

        const excluir = document.createElement('button');
        excluir.className = 'botao-limpar';
        excluir.textContent = 'Excluir';

        if (exame.status !== 'Solicitado' ||
            exame.resultado ||
            exame.laudo) {

            excluir.dataset.protegido = 'true';
        }
        excluir.disabled = !podeEditar || salvando ||
            exame.status !== 'Solicitado' ||
            Boolean(exame.resultado) ||
            Boolean(exame.laudo);

        excluir.addEventListener('click', function () {

            excluirExame(exame.id);
        });

        acoes.appendChild(editar);
        acoes.appendChild(excluir);

        cartao.appendChild(acoes);

        lista.appendChild(cartao);
    }

    resumo.textContent = nomes.join(' | ');
}

// Obter valores dos campos
function obterDados(campos) {

    const dados = {};

    for (const campo of campos) {

        dados[campo] =
            document.getElementById(campo).value.trim();
    }

    return dados;
}

// Criar pedido quando necessario
async function criarPedido() {

    if (pedidoExiste) {

        return;
    }

    await requisitar(
        '/exames/' + atendimentoId,
        'POST',
        {}
    );

    pedidoExiste = true;
}

// Limpar campos do exame
function limparExame() {

    for (const campo of camposExame) {

        document.getElementById(campo).value = '';
    }

    exameEditando = null;

    document.getElementById('prioridade').value = 'Rotina';
    document.getElementById('status').value = 'Solicitado';

    botaoAdicionar.textContent = 'Adicionar Exame';
}

// Preparar edicao do exame
function editarExame(exame) {

    if (!podeEditar || salvando) {

        return;
    }

    exameEditando = exame.id;

    for (const campo of camposExame) {

        document.getElementById(campo).value =
            exame[campo] || '';
    }

    botaoAdicionar.textContent = 'Atualizar Exame';

    document.getElementById('nome_exame').focus();
}

// Adicionar ou atualizar exame
async function salvarExame() {

    if (!podeEditar || salvando) {

        return;
    }

    const dados = obterDados(camposExame);

    // Validar prioridade
    if (dados.prioridade !== 'Rotina' &&
        dados.prioridade !== 'Urgente') {

        alert('Informe a prioridade: Rotina ou Urgente.');

        return;
    }

    // Validar status
    const statusPermitidos = [
        'Solicitado',
        'Agendado',
        'Realizado',
        'Liberado',
        'Cancelado'
    ];

    if (!statusPermitidos.includes(dados.status)) {

        alert('Informe um status valido: Solicitado, Agendado, Realizado, Liberado ou Cancelado.');

        return;
    }

    if (!dados.nome_exame) {

        alert('Informe o nome do exame');

        return;
    }

    salvando = true;

    bloquearCampos(true);

    try {

        await criarPedido();

        let rota =
            '/exames/' + atendimentoId + '/itens';

        let metodo = 'POST';

        if (exameEditando !== null) {

            rota += '/' + exameEditando;

            metodo = 'PUT';
        }

        const resultado = await requisitar(
            rota,
            metodo,
            dados
        );

        limparExame();

        await atualizarExames();

        alert(resultado.mensagem);

    } catch (erro) {

        podeEditar = false;

        alert(erro.message + '. Atualize a pagina para conferir os dados.');

    } finally {

        salvando = false;

        bloquearCampos(!podeEditar);
    }
}

// Excluir exame
async function excluirExame(id) {

    if (!podeEditar || salvando) {

        return;
    }

    if (!confirm('Deseja excluir este exame?')) {

        return;
    }

    salvando = true;

    bloquearCampos(true);

    try {

        const resultado = await requisitar(
            '/exames/' + atendimentoId + '/itens/' + id,
            'DELETE'
        );

        if (exameEditando === id) {

            limparExame();
        }

        await atualizarExames();

        alert(resultado.mensagem);

    } catch (erro) {

        podeEditar = false;

        alert(erro.message + '. Atualize a pagina para conferir os dados.');

    } finally {

        salvando = false;

        bloquearCampos(!podeEditar);
    }
}

// Salvar orientacoes da pedido
async function salvarPedido() {

    if (!podeEditar || salvando) {

        return;
    }

    const exame = obterDados(camposExame);

    if (exameEditando !== null ||
        exame.nome_exame ||
        exame.tipo_exame ||
        exame.indicacao_clinica ||
        exame.convenio_autorizacao ||
        exame.data_prevista ||
        exame.resultado ||
        exame.laudo ||
        exame.prioridade !== 'Rotina' ||
        exame.status !== 'Solicitado') {

        alert('Adicione ou atualize o exame antes de salvar a solicitacao.');

        return;
    }

    const dados = obterDados(camposOrientacao);

    salvando = true;

    bloquearCampos(true);

    try {

        const metodo = pedidoExiste ? 'PUT' : 'POST';

        const resultado = await requisitar(
            '/exames/' + atendimentoId,
            metodo,
            dados
        );

        pedidoExiste = true;

        alert(resultado.mensagem);

    } catch (erro) {

        podeEditar = false;

        alert(erro.message + '. Atualize a pagina para conferir os dados.');

    } finally {

        salvando = false;

        bloquearCampos(!podeEditar);
    }
}

// Limpar campos sem excluir dados do banco
function limparPedido() {

    if (!podeEditar || salvando) {

        return;
    }

    if (!confirm('Deseja limpar os campos? Os exames cadastrados serao mantidos.')) {

        return;
    }

    limparExame();

    for (const campo of camposOrientacao) {

        document.getElementById(campo).value = '';
    }
}

// Eventos dos botoes
botaoAdicionar.addEventListener('click', salvarExame);
botaoSalvar.addEventListener('click', salvarPedido);
botaoLimpar.addEventListener('click', limparPedido);

// Iniciar pagina
async function iniciarPagina() {

    bloquearCampos(true);

    configurarAbas();

    try {

        const conectado = await carregarMedico();

        if (!conectado) {

            return;
        }

        await carregarAtendimento();

        await carregarPedido();

        bloquearCampos(!podeEditar);

    } catch (erro) {

        podeEditar = false;

        bloquearCampos(true);

        alert(erro.message);
    }
}

iniciarPagina();
