// Identificar atendimento pela URL
const parametros = new URLSearchParams(window.location.search);
const atendimentoId = parametros.get('id');

// Dados do atendimento
let medicoConectado = null;
let podeEditar = false;
let enviando = false;
let anexos = [];

// Campos do formulario
const campos = [
    'nome_documento',
    'tipo_documento',
    'data_documento',
    'descricao'
];

// Bloquear ou liberar formulario
function bloquearCampos(bloquear) {

    for (const campo of campos) {

        document.getElementById(campo).readOnly = bloquear;
    }

    document.getElementById('arquivo').disabled = bloquear;
    document.getElementById('botao-adicionar').disabled = bloquear;
    document.getElementById('botao-limpar').disabled = bloquear;
}

// Verificar permissao do medico
function verificarPermissao(atendimento) {

    podeEditar = medicoConectado !== null &&
        medicoConectado.perfil === 'Médico' &&
        medicoConectado.id === atendimento.usuario_id &&
        atendimento.status === 'Em andamento';

    bloquearCampos(!podeEditar);
}


function calcularIdade(dataNascimento) {

    if (!dataNascimento) {

        return 'Idade nao informada';
    }

    const nascimento = new Date(dataNascimento);
    const hoje = new Date();

    if (isNaN(nascimento.getTime()) || nascimento > hoje) {

        return 'Idade invalida';
    }

    let idade = hoje.getFullYear() - nascimento.getFullYear();

    const mes = hoje.getMonth() - nascimento.getMonth();

    if (mes < 0 || (mes === 0 && hoje.getDate() < nascimento.getDate())) {

        idade--;
    }

    if (idade === 0) {

        return 'Menor de 1 ano';
    }

    if (idade === 1) {

        return '1 ano';
    }

    return idade + ' anos';
}

async function carregarPaciente(pacienteId, status) {

    try {

        const resposta = await fetch('/pacientes/' + pacienteId);

        if (!resposta.ok) {

            console.error('Erro ao carregar paciente');
            return;
        }

        const paciente = await resposta.json();

        const idade = calcularIdade(paciente.data_nascimento);

        document.getElementById('nome-paciente').textContent =
            paciente.nome;

        document.getElementById('dados-paciente').textContent =
            idade + ' | ' +
            (paciente.sexo || 'Sexo nao informado') + ' | ' +
            status;

        document.getElementById('prontuario-paciente').textContent =
            'Paciente: ' + paciente.id;

        document.getElementById('convenio-paciente').textContent =
            'Convênio: ' + (paciente.convenio || 'Nao informado');

    } catch (erro) {

        console.error(erro);
    }
}

async function carregarMedico() {

    try {

        const resposta = await fetch('/sessao');

        if (!resposta.ok) {

            document.getElementById('nome-medico').textContent =
                'Sessao indisponivel';

            return;
        }

        const medico = await resposta.json();

        medicoConectado = medico;

        document.getElementById('nome-medico').textContent =
            medico.nome;

        document.getElementById('dados-medico').textContent =
            medico.perfil;

    } catch (erro) {

        console.error(erro);

        document.getElementById('nome-medico').textContent =
            'Erro ao carregar medico';
    }
}

function configurarAbas() {

    if (!Number.isInteger(atendimentoId) || atendimentoId <= 0) {

        return;
    }

    const abas = document.querySelectorAll('.abas a');

    for (const aba of abas) {

        aba.href = aba.href + '?id=' + atendimentoId;
    }
}

// Carregar atendimento
async function carregarAtendimento() {

    if (!atendimentoId) {

        alert('Atendimento nao informado');
        return;
    }

    try {

        const resposta = await fetch('/atendimentos/' + atendimentoId);

        if (resposta.status === 401) {

            window.location.href = '/login.html';
            return;
        }

        if (!resposta.ok) {

            alert('Atendimento nao encontrado');
            return;
        }

        const atendimento = await resposta.json();

        await carregarPaciente(
            atendimento.paciente_id,
            atendimento.status
        );

        await carregarAnexos();

        verificarPermissao(atendimento);

        exibirAnexos();

    } catch (erro) {

        console.error(erro);
        bloquearCampos(true);
    }
}

// Realizar requisicao para API
async function requisitar(rota, opcoes) {

    const resposta = await fetch(rota, opcoes);
    const dados = await resposta.json();

    if (resposta.status === 401) {

        window.location.href = '/login.html';
        throw new Error('Sessao encerrada');
    }

    if (!resposta.ok) {

        if (resposta.status === 403 ||
            resposta.status === 404 ||
            resposta.status === 409 ||
            dados.mensagem === 'Atendimento ja finalizado') {

            podeEditar = false;
            bloquearCampos(true);
            exibirAnexos();
        }

        throw new Error(dados.mensagem || 'Erro na requisicao');
    }

    return dados;
}

// Carregar documentos
async function carregarAnexos() {

    anexos = await requisitar(
        '/anexos/' + atendimentoId
    );

    exibirAnexos();
}

// Formatar tamanho do arquivo
function formatarTamanho(tamanho) {

    if (tamanho < 1024) {

        return tamanho + ' bytes';
    }

    if (tamanho < 1024 * 1024) {

        return (tamanho / 1024).toFixed(1) + ' KB';
    }

    return (tamanho / (1024 * 1024)).toFixed(1) + ' MB';
}

// Formatar data do documento
function formatarData(data) {

    if (!data) {

        return 'Nao informada';
    }

    return data.slice(0, 10).split('-').reverse().join('/');
}

// Exibir documentos na tela
function exibirAnexos() {

    const lista = document.getElementById('lista-anexos');

    const busca = document.getElementById(
        'buscar-documento'
    ).value.trim().toLowerCase();

    lista.textContent = '';

    const documentos = anexos.filter(anexo => {

        const texto = [
            anexo.nome_documento,
            anexo.tipo_documento,
            anexo.nome_arquivo,
            anexo.descricao,
            anexo.medico
        ].join(' ').toLowerCase();

        return texto.includes(busca);
    });

    if (documentos.length === 0) {

        lista.textContent = busca
            ? 'Nenhum documento encontrado'
            : 'Nenhum documento anexado';

        return;
    }

    for (const anexo of documentos) {

        const cartao = document.createElement('div');
        cartao.className = 'sistema-exame';

        const titulo = document.createElement('h4');
        titulo.textContent = anexo.nome_documento;

        const tipo = document.createElement('p');
        tipo.textContent = 'Tipo: ' +
            (anexo.tipo_documento || 'Nao informado');

        const arquivo = document.createElement('p');
        arquivo.textContent = 'Arquivo: ' + anexo.nome_arquivo;

        const data = document.createElement('p');
        data.textContent = 'Data: ' +
            formatarData(anexo.data_documento);

        const medico = document.createElement('p');
        medico.textContent = 'Responsavel: ' + anexo.medico;

        const tamanho = document.createElement('p');
        tamanho.textContent = 'Tamanho: ' +
            formatarTamanho(anexo.tamanho_arquivo);

        const descricao = document.createElement('p');
        descricao.textContent = 'Descricao: ' +
            (anexo.descricao || 'Nao informada');

        const acoes = document.createElement('div');
        acoes.className = 'acoes-exame';

        const rota = '/anexos/' +
            atendimentoId + '/' + anexo.id;

        // Botao visualizar
        const visualizar = document.createElement('button');
        visualizar.className = 'botao-salvar';
        visualizar.textContent = 'Visualizar';

        visualizar.addEventListener('click', function () {

            window.open(
                rota + '/visualizar',
                '_blank',
                'noopener'
            );
        });

        // Botao baixar
        const baixar = document.createElement('button');
        baixar.className = 'botao-salvar';
        baixar.textContent = 'Baixar';

        baixar.addEventListener('click', function () {

            window.location.href = rota + '/baixar';
        });

        // Botao excluir
        const excluir = document.createElement('button');
        excluir.className = 'botao-limpar';
        excluir.textContent = 'Excluir';
        excluir.disabled = !podeEditar || enviando;

        excluir.addEventListener('click', function () {

            excluirAnexo(anexo.id);
        });

        acoes.appendChild(visualizar);
        acoes.appendChild(baixar);
        acoes.appendChild(excluir);

        cartao.appendChild(titulo);
        cartao.appendChild(tipo);
        cartao.appendChild(arquivo);
        cartao.appendChild(data);
        cartao.appendChild(medico);
        cartao.appendChild(tamanho);
        cartao.appendChild(descricao);
        cartao.appendChild(acoes);

        lista.appendChild(cartao);
    }
}

// Converter arquivo para Base64
function converterArquivo(arquivo) {

    return new Promise((resolver, rejeitar) => {

        const leitor = new FileReader();

        leitor.onload = function () {

            resolver(leitor.result.split(',')[1]);
        };

        leitor.onerror = function () {

            rejeitar(new Error('Erro ao ler arquivo'));
        };

        leitor.readAsDataURL(arquivo);
    });
}

// Limpar campos do formulario
function limparFormulario() {

    for (const campo of campos) {

        document.getElementById(campo).value = '';
    }

    document.getElementById('arquivo').value = '';
}

// Adicionar documento
async function adicionarAnexo() {

    if (!podeEditar || enviando) {

        return;
    }

    const dados = {};

    for (const campo of campos) {

        dados[campo] = document.getElementById(
            campo
        ).value.trim();
    }

    const arquivo = document.getElementById(
        'arquivo'
    ).files[0];

    if (!dados.nome_documento || !arquivo) {

        alert('Informe o nome e selecione um arquivo');
        return;
    }

    // Verificar tamanho
    if (arquivo.size === 0 ||
        arquivo.size > 5 * 1024 * 1024) {

        alert('O arquivo deve ter ate 5 MB');
        return;
    }

    // Verificar extensao
    if (!/\.(pdf|jpg|jpeg|png)$/i.test(arquivo.name)) {

        alert('Selecione um arquivo PDF, JPG ou PNG');
        return;
    }

    enviando = true;
    bloquearCampos(true);
    exibirAnexos();

    try {

        dados.nome_arquivo = arquivo.name;
        dados.arquivo = await converterArquivo(arquivo);

        const resultado = await requisitar(
            '/anexos/' + atendimentoId,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(dados)
            }
        );

        limparFormulario();

        alert(resultado.mensagem);

        await carregarAnexos();

    } catch (erro) {

        alert(erro.message);

        // Evitar novo envio sem conferir o resultado
        podeEditar = false;

    } finally {

        enviando = false;
        bloquearCampos(!podeEditar);
        exibirAnexos();
    }
}

// Excluir documento
async function excluirAnexo(anexoId) {

    if (!podeEditar || enviando) {

        return;
    }

    if (!confirm('Deseja excluir definitivamente este documento?')) {

        return;
    }

    enviando = true;
    bloquearCampos(true);
    exibirAnexos();

    try {

        const resultado = await requisitar(
            '/anexos/' + atendimentoId + '/' + anexoId,
            {
                method: 'DELETE'
            }
        );

        alert(resultado.mensagem);

        await carregarAnexos();

    } catch (erro) {

        alert(erro.message);
        podeEditar = false;

    } finally {

        enviando = false;
        bloquearCampos(!podeEditar);
        exibirAnexos();
    }
}

// Iniciar a pagina
async function iniciarPagina() {

    bloquearCampos(true);

    configurarAbas();

    document.getElementById(
        'botao-adicionar'
    ).addEventListener('click', adicionarAnexo);

    document.getElementById(
        'botao-limpar'
    ).addEventListener('click', function () {

        if (podeEditar && !enviando &&
            confirm('Deseja limpar o formulario?')) {

            limparFormulario();
        }
    });

    document.getElementById(
        'buscar-documento'
    ).addEventListener('input', exibirAnexos);

    await carregarMedico();

    await carregarAtendimento();
}

iniciarPagina();
