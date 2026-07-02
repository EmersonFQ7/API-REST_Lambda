// Lambda: GestionEstudiantes
// Registro Cloud Innovation Day - Tecsup Cloud Academy
// Runtime: Node.js 22.x
// Autor: [Tu nombre aquí]

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  PutCommand,
  ScanCommand,
  GetCommand,
  DeleteCommand,
} from "@aws-sdk/lib-dynamodb";

// Inicializa el cliente de DynamoDB (fuera del handler para reutilizar la conexión)
const client = new DynamoDBClient({});
const dynamo = DynamoDBDocumentClient.from(client);

const TABLE_NAME = "EstudiantesEvento";

// Función auxiliar para armar la respuesta HTTP
const respuesta = (statusCode, body) => ({
  statusCode,
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  },
  body: JSON.stringify(body),
});

export const handler = async (event) => {
  console.log("Evento recibido:", JSON.stringify(event));

  try {
    const method = event.httpMethod || event.requestContext?.http?.method;
    const path = event.resource || event.rawPath || event.path;
    const pathParameters = event.pathParameters || {};

    // ============ POST /estudiantes → Registrar ============
    if (method === "POST" && path.includes("/estudiantes") && !pathParameters.id) {
      const datos = JSON.parse(event.body);

      // Validar campos obligatorios
      const camposRequeridos = ["id", "nombres", "apellidos", "correo", "carrera", "ciclo", "fechaRegistro"];
      const faltantes = camposRequeridos.filter((c) => !datos[c]);
      if (faltantes.length > 0) {
        return respuesta(400, {
          mensaje: "Faltan campos obligatorios",
          camposFaltantes: faltantes,
        });
      }

      await dynamo.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: datos,
          ConditionExpression: "attribute_not_exists(id)", // Evita duplicados
        })
      );

      return respuesta(201, {
        mensaje: "Estudiante registrado correctamente",
        id: datos.id,
      });
    }

    // ============ GET /estudiantes/{id} → Consultar por ID ============
    if (method === "GET" && pathParameters.id) {
      const result = await dynamo.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { id: pathParameters.id },
        })
      );

      if (!result.Item) {
        return respuesta(404, {
          mensaje: "No se encontró el estudiante solicitado",
        });
      }

      return respuesta(200, result.Item);
    }

    // ============ GET /estudiantes → Listar todos ============
    if (method === "GET" && path.includes("/estudiantes")) {
      const result = await dynamo.send(
        new ScanCommand({ TableName: TABLE_NAME })
      );

      return respuesta(200, result.Items || []);
    }

    // ============ DELETE /estudiantes/{id} → Eliminar ============
    if (method === "DELETE" && pathParameters.id) {
      // Verificamos primero que exista para dar mejor respuesta
      const existe = await dynamo.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { id: pathParameters.id },
        })
      );

      if (!existe.Item) {
        return respuesta(404, {
          mensaje: "No se encontró el estudiante solicitado",
        });
      }

      await dynamo.send(
        new DeleteCommand({
          TableName: TABLE_NAME,
          Key: { id: pathParameters.id },
        })
      );

      return respuesta(200, {
        mensaje: "Estudiante eliminado correctamente",
        id: pathParameters.id,
      });
    }

    // ============ Ruta no encontrada ============
    return respuesta(404, {
      mensaje: "Ruta no encontrada",
      metodo: method,
      ruta: path,
    });
  } catch (error) {
    console.error("Error en la ejecución:", error);

    // Manejo específico para intento de duplicado
    if (error.name === "ConditionalCheckFailedException") {
      return respuesta(409, {
        mensaje: "Ya existe un estudiante con ese ID",
      });
    }

    return respuesta(500, {
      mensaje: "Error interno del servidor",
      error: error.message,
    });
  }
};
