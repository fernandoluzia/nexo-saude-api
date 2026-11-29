const formulario = document.getElementById('form-consulta');
const paciente = document.getElementById('paciente');
const medico = document.getElementById('medico');
const botaoCadastrar = document.getElementById('cadastrar');

const parametros = new URLSearchParams(window.location.search);
const id = parametros.get('id');

// Carregar pacientes
async function carregarPacientes() {

    const resposta = await fetch('/pacientes');

    if (!resposta.ok) {
        throw new Error('Erro ao buscar pacientes.');
    }

    const pacientes = await resposta.json();

    pacientes.forEach(dados => {

        if (dados.status === 'Ativo') {

            const opcao = document.createElement('option');

            opcao.value = dados.id;
            opcao.textContent = dados.nome;

            paciente.appendChild(opcao);
        }
    });
}

// Carregar médicos
async function carregarMedicos() {

    const resposta = await fetch('/consultas/medicos');

    if (!resposta.ok) {
        throw new Error('Erro ao buscar médicos.');
    }

    const medicos = await resposta.json();

    medicos.forEach(dados => {

        const opcao = document.createElement('option');

        opcao.value = dados.id;
        opcao.textContent = dados.nome;

        medico.appendChild(opcao);
    });
}

// Buscar consulta para edição
async function carregarConsulta() {

    const resposta = await fetch('/consultas/' + id);

    if (!resposta.ok) {
        throw new Error('Erro ao buscar consulta.');
    }

    const consulta = await resposta.json();

    paciente.value = consulta.paciente_id;
    medico.value = consulta.medico_id;

    document.getElementById('tipo').value =
        consulta.tipo;

    document.getElementById('data').value =
        consulta.data_consulta.slice(0, 10);

    document.getElementById('horario').value =
        consulta.horario.slice(0, 5);

    document.getElementById('status').value =
        consulta.status;

    document.getElementById('observacoes').value =
        consulta.observacoes || '';

    document.getElementById('titulo').textContent =
        'Editar Consulta';

    document.getElementById('descricao').textContent =
        'Atualize os dados da consulta.';

    document.getElementById('campo-status').hidden = false;

    botaoCadastrar.textContent = 'Salvar alterações';
}

// Salvar consulta
formulario.addEventListener('submit', async function (evento) {

    evento.preventDefault();

    const dados = {
        paciente_id: Number(paciente.value),
        medico_id: Number(medico.value),
        tipo: document.getElementById('tipo').value,
        data_consulta: document.getElementById('data').value,
        horario: document.getElementById('horario').value,
        status: document.getElementById('status').value,
        observacoes: document.getElementById('observacoes').value
    };

    let rota = '/consultas';
    let metodo = 'POST';

    if (id) {
        rota = '/consultas/' + id;
        metodo = 'PUT';
    }

    botaoCadastrar.disabled = true;

    try {

        const resposta = await fetch(rota, {
            method: metodo,
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(dados)
        });

        const resultado = await resposta.json();

        alert(resultado.mensagem);

        if (resposta.ok) {
            window.location.href = '/consultas.html';
        }

    } catch (erro) {

        alert('Erro ao salvar consulta.');

    } finally {

        botaoCadastrar.disabled = false;
    }
});

// Iniciar formulário
async function iniciar() {

    botaoCadastrar.disabled = true;

    try {

        await carregarPacientes();
        await carregarMedicos();

        if (id) {
            await carregarConsulta();
        }

        botaoCadastrar.disabled = false;

    } catch (erro) {

        alert(erro.message);
    }
}

iniciar();